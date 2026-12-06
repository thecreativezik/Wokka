import { JobDetail, Payment } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { errorOf, fakeGateway, ids, NOW, testApp } from "../test-support";

const booking = {
  siteId: ids.site,
  categoryCode: "cleaning_regular",
  scheduledStart: "2026-12-08T09:00:00+00:00",
  items: [{ rateItemId: ids.room, quantity: 2 }],
};
const pay = { method: "mobile_money", phone: "+233551234987", network: "mtn" };

async function setup(options: { now?: () => Date } = {}) {
  const fake = fakeGateway();
  const t = testApp({ gateway: fake.gateway, ...options });
  const job = JobDetail.parse(await (await t.call("POST", "/jobs", booking)).json());
  return { ...t, fake, job };
}

describe("POST /jobs/:id/pay", () => {
  it("sends a prompt and returns a pending payment", async () => {
    const { call, fake, job } = await setup();
    const res = await call("POST", `/jobs/${job.id}/pay`, pay);
    expect(res.status).toBe(202);
    const payment = Payment.parse(await res.json());
    expect(payment).toMatchObject({
      status: "pending",
      nextAction: "approve_on_phone",
      amount: { amount: 13000 },
    });
    expect(fake.calls[0]?.args[0]).toMatchObject({
      amountPesewas: 13000,
      phone: "0551234987",
      network: "mtn",
      email: "233551234987@customers.wokka.invalid",
    });
  });

  it("reuses a pending attempt instead of charging twice", async () => {
    const { call, fake, job } = await setup();
    const first = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());
    const second = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());
    expect(second.id).toBe(first.id);
    expect(fake.calls.filter((c) => c.method === "charge")).toHaveLength(1);
  });

  it("only takes Ghana numbers", async () => {
    const { call, job } = await setup();
    const res = await call("POST", `/jobs/${job.id}/pay`, { ...pay, phone: "+2348012345678" });
    expect((await errorOf(res)).code).toBe("unsupported_phone");
  });

  it("answers 503 when no provider is configured", async () => {
    const t = testApp();
    const job = JobDetail.parse(await (await t.call("POST", "/jobs", booking)).json());
    expect((await t.call("POST", `/jobs/${job.id}/pay`, pay)).status).toBe(503);
  });

  it("marks the job paid when the provider confirms straight away", async () => {
    const { call, fake, job } = await setup();
    fake.nextCharge = { status: "succeeded", nextAction: null, displayText: null, message: null };
    fake.nextVerify = {
      ...fake.nextVerify,
      status: "succeeded",
      amountPesewas: 13000,
      feePesewas: 254,
      paidAt: NOW.toISOString(),
    };
    const payment = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());
    expect(payment.status).toBe("succeeded");
    expect(JobDetail.parse(await (await call("GET", `/jobs/${job.id}`)).json()).status).toBe(
      "paid",
    );
    expect((await errorOf(await call("POST", `/jobs/${job.id}/pay`, pay))).code).toBe(
      "already_paid",
    );
  });

  it("records a failed charge", async () => {
    const { call, fake, job } = await setup();
    fake.nextCharge = {
      status: "failed",
      nextAction: null,
      displayText: null,
      message: "Insufficient funds",
    };
    const payment = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());
    expect(payment).toMatchObject({ status: "failed", failureReason: "Insufficient funds" });
  });

  it("refreshes an expired quote when the price hasn't changed", async () => {
    let now = NOW;
    const { call, job } = await setup({ now: () => now });
    now = new Date(NOW.getTime() + 2 * 3_600_000); // quote held 60 minutes
    expect((await call("POST", `/jobs/${job.id}/pay`, pay)).status).toBe(202);
    const after = JobDetail.parse(await (await call("GET", `/jobs/${job.id}`)).json());
    expect(new Date(after.quoteExpiresAt ?? 0).getTime()).toBe(now.getTime() + 60 * 60_000);
  });

  it("refuses an expired quote whose price has changed", async () => {
    let now = NOW;
    const { call, deps, job } = await setup({ now: () => now });
    now = new Date(NOW.getTime() + 2 * 3_600_000);
    const card = await deps.data.loadRateCard();
    deps.data.loadRateCard = async () => ({
      ...card,
      items: card.items.map((i) => ({ ...i, unitPricePesewas: i.unitPricePesewas + 500 })),
    });
    const res = await call("POST", `/jobs/${job.id}/pay`, pay);
    expect(res.status).toBe(409);
    expect(await errorOf(res)).toMatchObject({
      code: "price_changed",
      details: { newTotal: { amount: 14000 } },
    });
  });
});

describe("GET /payments/:id", () => {
  it("checks with the provider while pending and applies success", async () => {
    let now = NOW;
    const { call, fake, job } = await setup({ now: () => now });
    const payment = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());

    now = new Date(NOW.getTime() + 10_000);
    fake.nextVerify = {
      ...fake.nextVerify,
      status: "succeeded",
      amountPesewas: 13000,
      feePesewas: 254,
      paidAt: now.toISOString(),
    };
    const polled = Payment.parse(await (await call("GET", `/payments/${payment.id}`)).json());
    expect(polled.status).toBe("succeeded");
    expect(JobDetail.parse(await (await call("GET", `/jobs/${job.id}`)).json()).status).toBe(
      "paid",
    );
  });

  it("404s for an unknown payment", async () => {
    expect((await testApp().call("GET", `/payments/${ids.site}`)).status).toBe(404);
  });
});

describe("POST /payments/:id/otp", () => {
  it("passes the code on when the network asked for one", async () => {
    const { call, fake, job } = await setup();
    fake.nextCharge = {
      status: "pending",
      nextAction: "enter_otp",
      displayText: "Enter the code",
      message: null,
    };
    const payment = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());
    expect(payment.nextAction).toBe("enter_otp");
    fake.nextCharge = {
      status: "pending",
      nextAction: "approve_on_phone",
      displayText: "Approve",
      message: null,
    };
    const after = Payment.parse(
      await (await call("POST", `/payments/${payment.id}/otp`, { otp: "123456" })).json(),
    );
    expect(after.nextAction).toBe("approve_on_phone");
    expect(fake.calls.at(-1)).toMatchObject({
      method: "otp",
      args: [expect.any(String), "123456"],
    });
  });

  it("refuses a code nobody asked for", async () => {
    const { call, job } = await setup();
    const payment = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());
    expect(
      (await errorOf(await call("POST", `/payments/${payment.id}/otp`, { otp: "1234" }))).code,
    ).toBe("otp_not_expected");
  });
});

describe("POST /webhooks/paystack", () => {
  const hook = (body: unknown) => ({
    method: "POST",
    headers: { "content-type": "application/json", "x-paystack-signature": "x" },
    body: JSON.stringify(body),
  });

  it("rejects an unsigned call", async () => {
    const { app, fake } = await setup();
    fake.webhookValid = false;
    expect(
      (await app.request("/webhooks/paystack", hook({ event: "charge.success" }))).status,
    ).toBe(401);
  });

  it("applies charge.success after re-checking with the provider", async () => {
    const { app, call, fake, job } = await setup();
    const payment = Payment.parse(await (await call("POST", `/jobs/${job.id}/pay`, pay)).json());
    const charged = fake.calls[0]?.args[0] as { reference: string } | undefined;
    const reference = charged?.reference;
    fake.nextVerify = {
      ...fake.nextVerify,
      status: "succeeded",
      amountPesewas: 13000,
      feePesewas: 254,
      paidAt: NOW.toISOString(),
    };
    const res = await app.request(
      "/webhooks/paystack",
      hook({ event: "charge.success", data: { reference } }),
    );
    expect(res.status).toBe(200);
    expect(Payment.parse(await (await call("GET", `/payments/${payment.id}`)).json()).status).toBe(
      "succeeded",
    );
    expect(fake.calls.some((c) => c.method === "verify")).toBe(true);
  });

  it("ignores references that aren't ours", async () => {
    const { app } = await setup();
    const res = await app.request(
      "/webhooks/paystack",
      hook({ event: "charge.success", data: { reference: "probe" } }),
    );
    expect(res.status).toBe(200);
  });
});
