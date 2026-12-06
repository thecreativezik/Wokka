import { createHmac, timingSafeEqual } from "node:crypto";
import type { MomoNetwork } from "@wokka/contracts";
import {
  type ChargeResult,
  GatewayRejected,
  type GatewayStatus,
  type PaymentGateway,
  type VerifyResult,
} from "./gateway";

const PROVIDER_CODES: Record<MomoNetwork, string> = {
  mtn: "mtn",
  airteltigo: "atl",
  telecel: "vod",
};
const SIGNATURE_TOLERANCE_SECONDS = 300;

export interface PaystackConfig {
  secretKey: string;
  /** whsec_... signing secret for the timestamped Paystack-Signature header, if configured. */
  webhookSecret?: string | undefined;
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data?: T;
}

/** Charge statuses: https://paystack.com/docs/api/charge/ */
function chargeResult(data: {
  status?: string;
  display_text?: string;
  message?: string;
  gateway_response?: string;
}): ChargeResult {
  const text = data.display_text ?? null;
  const message = data.gateway_response ?? data.message ?? null;
  switch (data.status) {
    case "pay_offline":
      return { status: "pending", nextAction: "approve_on_phone", displayText: text, message };
    case "send_otp":
      return { status: "pending", nextAction: "enter_otp", displayText: text, message };
    case "success":
      return { status: "succeeded", nextAction: null, displayText: text, message };
    case "pending":
    case "ongoing":
    case "processing":
      return { status: "pending", nextAction: "approve_on_phone", displayText: text, message };
    default:
      // failed, or a flow we don't support (send_pin, open_url, send_birthday...).
      return {
        status: "failed",
        nextAction: null,
        displayText: null,
        message: message ?? `Unsupported status ${data.status}`,
      };
  }
}

function verifyStatus(status: string | undefined): GatewayStatus {
  if (status === "success") return "succeeded";
  if (status === "failed" || status === "abandoned" || status === "reversed") return "failed";
  return "pending";
}

export function createPaystackGateway(config: PaystackConfig): PaymentGateway {
  const baseUrl = config.baseUrl ?? "https://api.paystack.co";
  const doFetch = config.fetch ?? fetch;

  async function call<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
  ): Promise<PaystackEnvelope<T>> {
    const res = await doFetch(`${baseUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${config.secretKey}`, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => ({}))) as PaystackEnvelope<T>;
    if (res.status >= 500) throw new Error(`paystack ${path}: HTTP ${res.status}`);
    if (!json.status)
      throw new GatewayRejected(json.message || `Paystack refused the request (${res.status})`);
    return json;
  }

  return {
    async chargeMobileMoney(charge) {
      const res = await call<Parameters<typeof chargeResult>[0]>("POST", "/charge", {
        reference: charge.reference,
        amount: charge.amountPesewas,
        currency: "GHS",
        email: charge.email,
        mobile_money: { phone: charge.phone, provider: PROVIDER_CODES[charge.network] },
        metadata: charge.metadata,
      });
      return chargeResult(res.data ?? {});
    },

    async submitOtp(reference, otp) {
      const res = await call<Parameters<typeof chargeResult>[0]>("POST", "/charge/submit_otp", {
        reference,
        otp,
      });
      return chargeResult(res.data ?? {});
    },

    async verify(reference): Promise<VerifyResult> {
      const res = await call<{
        status?: string;
        amount?: number;
        currency?: string;
        fees?: number | null;
        paid_at?: string | null;
        gateway_response?: string;
      }>("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
      const d = res.data ?? {};
      return {
        status: verifyStatus(d.status),
        amountPesewas: d.amount ?? 0,
        currency: d.currency ?? "",
        feePesewas: d.fees ?? null,
        paidAt: d.paid_at ?? null,
        message: d.gateway_response ?? null,
        raw: res.data,
      };
    },

    verifyWebhook(rawBody, headers, now) {
      return (
        verifyTimestamped(rawBody, headers.get("paystack-signature"), config.webhookSecret, now) ||
        verifyLegacy(rawBody, headers.get("x-paystack-signature"), config.secretKey)
      );
    },
  };
}

const sameHex = (expected: Buffer, hex: string) => {
  if (!/^[0-9a-f]{128}$/i.test(hex)) return false;
  return timingSafeEqual(expected, Buffer.from(hex, "hex"));
};

/** x-paystack-signature: hex HMAC-SHA512 of the raw body, keyed with the secret key. */
export function verifyLegacy(rawBody: string, header: string | null, secretKey: string): boolean {
  if (!header) return false;
  return sameHex(createHmac("sha512", secretKey).update(rawBody).digest(), header);
}

/**
 * Paystack-Signature: "t=<unix>,v1=<keyid>:<hex>[,v1=...]". HMAC-SHA512 of "<t>.<raw body>" keyed
 * with the whole whsec_ secret; rejected if t is more than 5 minutes from now.
 */
export function verifyTimestamped(
  rawBody: string,
  header: string | null,
  secret: string | undefined,
  now: Date,
): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim());
  const t = parts.find((p) => p.startsWith("t="))?.slice(2);
  if (!t || !/^\d+$/.test(t)) return false;
  if (Math.abs(now.getTime() / 1000 - Number(t)) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha512", secret).update(`${t}.${rawBody}`).digest();
  return parts
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3))
    .map((v) => v.slice(v.indexOf(":") + 1))
    .some((sig) => sameHex(expected, sig));
}
