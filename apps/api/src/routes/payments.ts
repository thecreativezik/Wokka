import { randomBytes } from "node:crypto";
import { type Payment, routes } from "@wokka/contracts";
import type { Hono } from "hono";
import { HttpError, notFound } from "../errors";
import { mount } from "../http";
import { type ChargeResult, GatewayRejected, type PaymentGateway } from "../payments/gateway";
import type { AuthUser, Deps, PaymentRecord } from "../store/types";
import { bookerRole } from "./jobs";
import { priceForSite } from "./pricing";

/** Mobile money prompts expire after about 3 minutes; inside that window we reuse the attempt. */
const PENDING_REUSE_MS = 3 * 60_000;
/** Don't ask the provider about a pending payment more often than this. */
const VERIFY_AFTER_MS = 5_000;

const publicView = ({ reference, ...payment }: PaymentRecord): Payment => payment;

function requireGateway(deps: Deps): PaymentGateway {
  if (!deps.gateway)
    throw new HttpError(503, "payments_unavailable", "Payments aren't switched on yet.");
  return deps.gateway;
}

/** +233241234567 -> 0241234567. Mobile money here is Ghana-only. */
function localGhanaNumber(phone: string): string {
  const m = phone.match(/^\+233(\d{9})$/);
  if (!m)
    throw new HttpError(422, "unsupported_phone", "Use a Ghana mobile money number (+233...).");
  return `0${m[1]}`;
}

function newReference(jobRef: string) {
  return `${jobRef}-${randomBytes(4).toString("hex")}`;
}

/** Apply what the provider said right after a charge or OTP. */
async function applyCharge(
  deps: Deps,
  gateway: PaymentGateway,
  reference: string,
  result: ChargeResult,
) {
  if (result.status === "pending") {
    return deps.payments.setNextStep(reference, {
      nextAction: result.nextAction,
      displayText: result.displayText,
    });
  }
  if (result.status === "succeeded") return syncWithProvider(deps, gateway, reference);
  const current = await deps.payments.getByReference(reference);
  return deps.payments.applyResult(reference, {
    status: "failed",
    amountPesewas: current?.amount.amount ?? 0,
    feePesewas: null,
    paidAt: null,
    message: result.message,
    raw: null,
  });
}

/** Ask the provider for the payment's real state and apply it. The provider is the source of truth. */
export async function syncWithProvider(deps: Deps, gateway: PaymentGateway, reference: string) {
  const v = await gateway.verify(reference);
  if (v.status === "pending") {
    const current = await deps.payments.getByReference(reference);
    if (!current) throw new Error(`payment ${reference} not found`);
    return current;
  }
  if (v.status === "succeeded" && v.currency !== "GHS") {
    throw new Error(`payment ${reference} settled in ${v.currency}`);
  }
  return deps.payments.applyResult(reference, {
    status: v.status,
    amountPesewas: v.amountPesewas,
    feePesewas: v.feePesewas,
    paidAt: v.paidAt,
    message: v.message,
    raw: v.raw,
  });
}

export function registerPaymentRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.payJob, async ({ user, params, body }) => {
    const job = await deps.payments.getJobForPayment(user, params.jobId);
    if (!job) throw notFound("Job");
    if (!(await bookerRole(deps, user, job))) {
      throw new HttpError(403, "forbidden", "Only the person or business who booked can pay.");
    }
    if (job.status !== "quoted" || job.pricePesewas === null) {
      throw new HttpError(
        422,
        job.status === "paid" ? "already_paid" : "not_payable",
        "This job can't be paid now.",
      );
    }
    const phone = localGhanaNumber(body.phone);
    const gateway = requireGateway(deps);

    const recent = await deps.payments.findRecentPending(
      job.id,
      new Date(deps.now().getTime() - PENDING_REUSE_MS),
    );
    if (recent) return publicView(recent);

    await refreshQuoteIfExpired(deps, user, job);

    const reference = newReference(job.ref);
    await deps.payments.create({
      jobId: job.id,
      businessId: job.businessId,
      payerUserId: user.id,
      reference,
      amountPesewas: job.pricePesewas,
    });
    let result: ChargeResult;
    try {
      result = await gateway.chargeMobileMoney({
        reference,
        amountPesewas: job.pricePesewas,
        phone,
        network: body.network,
        email: `${body.phone.slice(1)}@${deps.paymentEmailDomain}`,
        metadata: { job_id: job.id, job_ref: job.ref },
      });
    } catch (err) {
      const message =
        err instanceof GatewayRejected ? err.message : "The payment provider didn't respond.";
      await deps.payments.applyResult(reference, {
        status: "failed",
        amountPesewas: job.pricePesewas,
        feePesewas: null,
        paidAt: null,
        message,
        raw: null,
      });
      if (err instanceof GatewayRejected) throw new HttpError(422, "payment_rejected", message);
      throw err;
    }
    return publicView(await applyCharge(deps, gateway, reference, result));
  });

  mount(app, deps, routes.getPayment, async ({ user, params }) => {
    const payment = await deps.payments.get(user, params.paymentId);
    if (!payment) throw notFound("Payment");
    const age = deps.now().getTime() - new Date(payment.createdAt).getTime();
    if (payment.status === "pending" && deps.gateway && age >= VERIFY_AFTER_MS) {
      return publicView(await syncWithProvider(deps, deps.gateway, payment.reference));
    }
    return publicView(payment);
  });

  mount(app, deps, routes.submitPaymentOtp, async ({ user, params, body }) => {
    const payment = await deps.payments.get(user, params.paymentId);
    if (!payment) throw notFound("Payment");
    if (payment.status !== "pending" || payment.nextAction !== "enter_otp") {
      throw new HttpError(422, "otp_not_expected", "This payment isn't waiting for a code.");
    }
    const gateway = requireGateway(deps);
    try {
      const result = await gateway.submitOtp(payment.reference, body.otp);
      return publicView(await applyCharge(deps, gateway, payment.reference, result));
    } catch (err) {
      if (err instanceof GatewayRejected) throw new HttpError(422, "payment_rejected", err.message);
      throw err;
    }
  });

  // Paystack webhook. Not in the contracts registry: only Paystack calls it.
  app.post("/webhooks/paystack", async (c) => {
    if (!deps.gateway) return c.json({ ok: false }, 503);
    const raw = await c.req.text();
    if (!deps.gateway.verifyWebhook(raw, c.req.raw.headers, deps.now())) {
      return c.json({ error: { code: "bad_signature", message: "Signature check failed." } }, 401);
    }
    const event = JSON.parse(raw) as { event?: string; data?: { reference?: string } };
    const reference = event.data?.reference;
    if (
      event.event === "charge.success" &&
      reference &&
      (await deps.payments.getByReference(reference))
    ) {
      // Re-read from Paystack rather than trusting the payload's amounts.
      await syncWithProvider(deps, deps.gateway, reference);
    }
    return c.json({ ok: true });
  });
}

async function refreshQuoteIfExpired(
  deps: Deps,
  user: AuthUser,
  job: NonNullable<Awaited<ReturnType<Deps["payments"]["getJobForPayment"]>>>,
) {
  if (job.quoteExpiresAt && new Date(job.quoteExpiresAt) > deps.now()) return;
  const { priced, expiresAt } = await priceForSite(deps, user, {
    siteId: job.siteId,
    categoryCode: job.categoryCode,
    scheduledStart: job.scheduledStart,
    items: job.lines,
  });
  if (priced.totalPesewas !== job.pricePesewas) {
    throw new HttpError(
      409,
      "price_changed",
      "Prices have changed since you booked. Please book again.",
      {
        newTotal: { amount: priced.totalPesewas, currency: "GHS" },
      },
    );
  }
  await deps.payments.extendQuote(job.id, expiresAt);
}
