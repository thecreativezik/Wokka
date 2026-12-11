import { AppConfig, JobPhoto } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { demoModeEnabled, paymentProvider } from "../config";
import type { PaymentRecord } from "../store/types";
import { testApp } from "../test-support";
import { createDemoGateway } from "./gateway";
import { demoAvatar, demoPhoto } from "./images";

describe("demo mode switch", () => {
  it("is on by default locally and can be turned off", () => {
    expect(demoModeEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(demoModeEnabled({ NODE_ENV: "test" })).toBe(true);
    expect(demoModeEnabled({ NODE_ENV: "development", DEMO_MODE: "0" })).toBe(false);
  });

  it("is always off in production and refuses to be forced on", () => {
    expect(demoModeEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(demoModeEnabled({ NODE_ENV: "development", VERCEL_ENV: "production" })).toBe(false);
    expect(() => demoModeEnabled({ NODE_ENV: "production", DEMO_MODE: "1" })).toThrow(
      /not allowed in production/,
    );
    expect(() =>
      demoModeEnabled({ NODE_ENV: "development", VERCEL_ENV: "production", DEMO_MODE: "1" }),
    ).toThrow();
  });

  it("simulates payments in demo mode even when a Paystack key is configured", () => {
    const key = { PAYSTACK_SECRET_KEY: "sk_test_x" };
    expect(paymentProvider(key, true)).toBe("demo");
    expect(paymentProvider({ ...key, DEMO_REAL_PAYMENTS: "1" }, true)).toBe("paystack");
    expect(paymentProvider(key, false)).toBe("paystack");
    expect(paymentProvider({}, false)).toBe("none");
    expect(paymentProvider({ DEMO_REAL_PAYMENTS: "1" }, true)).toBe("none");
  });

  it("GET /config reports it, and demo routes don't exist when it's off", async () => {
    const { call } = testApp();
    expect(AppConfig.parse(await (await call("GET", "/config", undefined, null)).json())).toEqual({
      booking: {
        minLeadMinutes: 120,
        maxDaysAhead: 60,
        earliestStartHour: 7,
        latestStartHour: 18,
        quoteHoldMinutes: 60,
      },
      demoMode: false,
      demo: null,
    });
    expect((await call("POST", "/demo/seed")).status).toBe(404);
  });
});

describe("demo payment provider", () => {
  const start = new Date("2026-12-07T09:00:00Z");
  let clock = start;
  const record = (over: Partial<PaymentRecord> = {}): PaymentRecord => ({
    id: "p",
    jobId: "j",
    status: "pending",
    amount: { amount: 30500, currency: "GHS" },
    nextAction: "approve_on_phone",
    displayText: null,
    failureReason: null,
    paidAt: null,
    createdAt: start.toISOString(),
    reference: "R1",
    ...over,
  });
  let stored = record();
  const gw = createDemoGateway({
    now: () => clock,
    approveAfterSeconds: 5,
    failingLocalPhone: "0200000000",
    otpCode: "123456",
    lookup: async (ref) => (ref === "R1" ? stored : null),
  });
  const charge = { reference: "R1", amountPesewas: 30500, email: "x@y.z", metadata: {} };

  it("prompts, then approves after the delay with Paystack's fee", async () => {
    expect(
      (await gw.chargeMobileMoney({ ...charge, phone: "0551234987", network: "mtn" })).nextAction,
    ).toBe("approve_on_phone");
    expect((await gw.verify("R1")).status).toBe("pending");
    clock = new Date(start.getTime() + 5_000);
    expect(await gw.verify("R1")).toMatchObject({
      status: "succeeded",
      amountPesewas: 30500,
      feePesewas: 595,
    });
  });

  it("declines the failing number and asks Telecel for a code", async () => {
    expect(
      (await gw.chargeMobileMoney({ ...charge, phone: "0200000000", network: "mtn" })).status,
    ).toBe("failed");
    expect(
      (await gw.chargeMobileMoney({ ...charge, phone: "0551234987", network: "telecel" }))
        .nextAction,
    ).toBe("enter_otp");
    stored = record({ nextAction: "enter_otp" });
    clock = new Date(start.getTime() + 60_000);
    expect((await gw.verify("R1")).status).toBe("pending");
    await expect(gw.submitOtp("R1", "000000")).rejects.toThrow(/Wrong code/);
    expect((await gw.submitOtp("R1", "123456")).nextAction).toBe("approve_on_phone");
  });
});

describe("demo images", () => {
  it("are valid URLs the photo contract accepts", () => {
    const url = demoPhoto("before", "Living room <1>", "job-1");
    expect(
      JobPhoto.parse({
        id: "8f4b6a43-6f2a-4b8e-9d55-6f1d1f6c2a10",
        kind: "before",
        url,
        takenAt: "2026-12-07T09:00:00Z",
      }).url,
    ).toBe(url);
    expect(decodeURIComponent(url)).toContain("Before · Living room &lt;1&gt;");
    expect(demoAvatar("Ama Mensah")).toMatch(/^data:image\/svg\+xml/);
  });
});
