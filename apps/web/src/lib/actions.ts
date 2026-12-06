"use server";

import type {
  CatalogueResponse,
  CreateJobBody,
  IncidentKind,
  JobDetail,
  MomoNetwork,
  Payment,
  QuoteRequest,
  QuoteResponse,
} from "@wokka/contracts";
import { redirect } from "next/navigation";
import { ApiFailure, api, simulatePaid } from "./api.server";
import { normalizeGhanaPhone } from "./format";
import { clearSession, saveSession, tokenForAction } from "./session.server";

/** Every action returns a result instead of throwing, so forms can show the message in place. */
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; fields?: Record<string, string> };

async function run<T>(fn: (token: string) => Promise<T>, needsAuth = true): Promise<Result<T>> {
  const token = needsAuth ? await tokenForAction() : "";
  if (needsAuth && !token)
    return {
      ok: false,
      code: "unauthorized",
      message: "Your session ended. Log in again to continue.",
    };
  try {
    return { ok: true, data: await fn(token ?? "") };
  } catch (e) {
    if (e instanceof ApiFailure) {
      const fields: Record<string, string> = {};
      if (Array.isArray(e.details)) {
        for (const d of e.details as { path?: unknown; message?: unknown }[]) {
          const key = Array.isArray(d.path) ? d.path.join(".") : String(d.path ?? "");
          if (key && typeof d.message === "string") fields[key] = d.message;
        }
      }
      return {
        ok: false,
        code: e.code,
        message: e.message,
        fields: Object.keys(fields).length ? fields : undefined,
      };
    }
    console.error(e);
    return {
      ok: false,
      code: "unexpected",
      message: "Something went wrong on our side. Please try again.",
    };
  }
}

/* ───────────── Login ───────────── */

export async function requestCode(
  rawPhone: string,
): Promise<Result<{ phone: string; retryAfterSeconds: number }>> {
  const phone = normalizeGhanaPhone(rawPhone);
  if (!phone)
    return {
      ok: false,
      code: "invalid_phone",
      message: "Enter a Ghana mobile number, like 024 123 4567.",
      fields: { phone: "Enter a Ghana mobile number, like 024 123 4567." },
    };
  const res = await run(async () => {
    const r = await api("requestOtp", { body: { phone } });
    return { phone, retryAfterSeconds: r.retryAfterSeconds };
  }, false);
  if (!res.ok && (res.code === "otp_failed" || res.code === "login_unavailable")) {
    const message =
      process.env.NODE_ENV === "production"
        ? "We can't send login codes right now. Please try again in a few minutes."
        : "Login codes can't be sent from this test setup yet. Use a test number: 020 000 0001, 020 000 0002 or 020 000 0003, with code 123456.";
    return { ...res, message, fields: { phone: message } };
  }
  return res;
}

export async function verifyCode(phone: string, code: string): Promise<Result<true>> {
  return run(async () => {
    const session = await api("verifyOtp", { body: { phone, code } });
    await saveSession(session);
    return true as const;
  }, false);
}

export async function logOut() {
  await clearSession();
  redirect("/login");
}

/* ───────────── Onboarding ───────────── */

export async function setUpBusiness(input: {
  businessId?: string;
  businessName: string;
  fullName?: string;
  siteName: string;
  zoneId: string;
  addressText?: string;
  landmark?: string;
}): Promise<Result<{ businessId: string }>> {
  return run(async (token) => {
    if (input.fullName?.trim())
      await api("updateMe", { body: { fullName: input.fullName.trim() } }, token);
    const business = input.businessId
      ? { id: input.businessId }
      : await api("createBusiness", { body: { name: input.businessName } }, token);
    await api(
      "createSite",
      {
        params: { businessId: business.id },
        body: {
          name: input.siteName,
          zoneId: input.zoneId,
          addressText: input.addressText || undefined,
          landmark: input.landmark || undefined,
        },
      },
      token,
    );
    return { businessId: business.id };
  });
}

/* ───────────── Booking ───────────── */

export async function loadCatalogue(zoneId: string): Promise<Result<CatalogueResponse>> {
  return run(() => api("catalogue", { query: { zoneId } }), false);
}

export async function getQuote(req: QuoteRequest): Promise<Result<QuoteResponse>> {
  return run((token) => api("quote", { body: req }, token));
}

export async function bookJob(body: CreateJobBody): Promise<Result<JobDetail>> {
  return run((token) => api("createJob", { body }, token));
}

export async function payForJob(
  jobId: string,
  rawPhone: string,
  network: MomoNetwork,
): Promise<Result<Payment>> {
  const phone = normalizeGhanaPhone(rawPhone);
  if (!phone)
    return {
      ok: false,
      code: "invalid_phone",
      message: "Enter the mobile money number to charge.",
      fields: { phone: "Enter the mobile money number to charge." },
    };
  return run((token) =>
    api("payJob", { params: { jobId }, body: { method: "mobile_money", phone, network } }, token),
  );
}

export async function checkPayment(paymentId: string): Promise<Result<Payment>> {
  return run((token) => api("getPayment", { params: { paymentId } }, token));
}

export async function sendPaymentCode(paymentId: string, otp: string): Promise<Result<Payment>> {
  return run((token) => api("submitPaymentOtp", { params: { paymentId }, body: { otp } }, token));
}

/**
 * Development only: marks a job paid on this server so the rest of the flow can be tried while
 * real mobile money isn't available (the current Paystack account can't charge Ghana numbers).
 */
export async function simulatePayment(jobId: string): Promise<Result<true>> {
  if (process.env.NODE_ENV === "production")
    return { ok: false, code: "forbidden", message: "Test payments are off in production." };
  simulatePaid(jobId);
  return { ok: true, data: true };
}

/* ───────────── A job ───────────── */

export async function loadJob(jobId: string): Promise<Result<JobDetail>> {
  return run((token) => api("getJob", { params: { jobId } }, token));
}

export async function cancelBooking(jobId: string, reason: string): Promise<Result<JobDetail>> {
  return run((token) => api("cancelJob", { params: { jobId }, body: { reason } }, token));
}

export async function confirmAndRate(
  jobId: string,
  rating: number,
  comment?: string,
): Promise<Result<JobDetail>> {
  return run((token) =>
    api(
      "confirmJob",
      { params: { jobId }, body: { rating, comment: comment || undefined } },
      token,
    ),
  );
}

export async function reportProblem(
  jobId: string,
  kind: Exclude<IncidentKind, "no_show">,
  description: string,
): Promise<Result<JobDetail>> {
  return run((token) =>
    api("reportIssue", { params: { jobId }, body: { kind, description } }, token),
  );
}
