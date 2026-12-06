import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GatewayRejected } from "./gateway";
import { createPaystackGateway, verifyLegacy, verifyTimestamped } from "./paystack";

function fakeFetch(responses: Record<string, { status?: number; body: unknown }>) {
  const requests: { url: string; init: RequestInit | undefined }[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, init });
    const key = Object.keys(responses).find((k) => url.endsWith(k));
    const r = key ? responses[key] : undefined;
    if (!r) throw new Error(`unexpected request ${url}`);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { fn, requests };
}

const charge = {
  reference: "WK-000001-abcd",
  amountPesewas: 30500,
  phone: "0551234987",
  network: "telecel" as const,
  email: "233551234987@customers.wokka.invalid",
  metadata: { job_id: "j1" },
};

describe("Paystack gateway", () => {
  it("sends a GHS mobile money charge with Paystack's provider code", async () => {
    const f = fakeFetch({
      "/charge": {
        body: {
          status: true,
          message: "Charge attempted",
          data: { status: "pay_offline", display_text: "Approve on phone" },
        },
      },
    });
    const gw = createPaystackGateway({ secretKey: "sk_test_x", fetch: f.fn });
    expect(await gw.chargeMobileMoney(charge)).toEqual({
      status: "pending",
      nextAction: "approve_on_phone",
      displayText: "Approve on phone",
      message: null,
    });
    const body = JSON.parse(String(f.requests[0]?.init?.body));
    expect(body).toMatchObject({
      amount: 30500,
      currency: "GHS",
      reference: "WK-000001-abcd",
      mobile_money: { phone: "0551234987", provider: "vod" },
    });
    expect(new Headers(f.requests[0]?.init?.headers).get("authorization")).toBe("Bearer sk_test_x");
  });

  it("maps send_otp and failures", async () => {
    const otp = fakeFetch({
      "/charge": {
        body: {
          status: true,
          message: "",
          data: { status: "send_otp", display_text: "Enter code" },
        },
      },
    });
    expect(
      (await createPaystackGateway({ secretKey: "k", fetch: otp.fn }).chargeMobileMoney(charge))
        .nextAction,
    ).toBe("enter_otp");
    const failed = fakeFetch({
      "/charge": {
        body: {
          status: true,
          message: "",
          data: { status: "failed", gateway_response: "Declined" },
        },
      },
    });
    expect(
      await createPaystackGateway({ secretKey: "k", fetch: failed.fn }).chargeMobileMoney(charge),
    ).toMatchObject({
      status: "failed",
      message: "Declined",
    });
  });

  it("raises GatewayRejected when Paystack refuses the request", async () => {
    const f = fakeFetch({
      "/charge": { status: 400, body: { status: false, message: "Invalid provider" } },
    });
    await expect(
      createPaystackGateway({ secretKey: "k", fetch: f.fn }).chargeMobileMoney(charge),
    ).rejects.toBeInstanceOf(GatewayRejected);
  });

  it("maps a verified transaction", async () => {
    const f = fakeFetch({
      "/transaction/verify/WK-1": {
        body: {
          status: true,
          message: "",
          data: {
            status: "success",
            amount: 30500,
            currency: "GHS",
            fees: 595,
            paid_at: "2026-12-07T09:00:00.000Z",
          },
        },
      },
    });
    expect(
      await createPaystackGateway({ secretKey: "k", fetch: f.fn }).verify("WK-1"),
    ).toMatchObject({
      status: "succeeded",
      amountPesewas: 30500,
      feePesewas: 595,
      currency: "GHS",
    });
  });
});

describe("webhook signatures", () => {
  const body = '{"event":"charge.success","data":{"reference":"WK-1"}}';

  it("accepts the legacy x-paystack-signature and rejects tampering", () => {
    const sig = createHmac("sha512", "sk_test_x").update(body).digest("hex");
    expect(verifyLegacy(body, sig, "sk_test_x")).toBe(true);
    expect(verifyLegacy(`${body} `, sig, "sk_test_x")).toBe(false);
    expect(verifyLegacy(body, "nope", "sk_test_x")).toBe(false);
  });

  it("accepts the timestamped Paystack-Signature within 5 minutes", () => {
    const now = new Date("2026-12-07T09:00:00Z");
    const t = Math.floor(now.getTime() / 1000);
    const sig = createHmac("sha512", "whsec_abc").update(`${t}.${body}`).digest("hex");
    const header = `t=${t},v1=key_1:${"0".repeat(128)},v1=key_2:${sig}`;
    expect(verifyTimestamped(body, header, "whsec_abc", now)).toBe(true);
    expect(verifyTimestamped(body, header, "whsec_other", now)).toBe(false);
    expect(verifyTimestamped(body, header, "whsec_abc", new Date(now.getTime() + 301_000))).toBe(
      false,
    );
  });
});
