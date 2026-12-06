import { JobDetail } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { errorOf, ids, testApp } from "../test-support";

const booking = {
  siteId: ids.site,
  categoryCode: "cleaning_regular",
  scheduledStart: "2026-12-08T09:00:00+00:00",
  items: [{ rateItemId: ids.room, quantity: 2 }],
  customerNotes: "Key under the mat",
};

describe("POST /jobs", () => {
  it("books a priced, quoted job for the site's business", async () => {
    const res = await testApp().call("POST", "/jobs", booking);
    expect(res.status).toBe(201);
    const job = JobDetail.parse(await res.json());
    expect(job).toMatchObject({
      status: "quoted",
      businessId: ids.business,
      total: { amount: 13000 },
    });
    expect(job.events[0]?.actorKind).toBe("business_member");
  });

  it("rejects a businessId that doesn't match the site", async () => {
    const res = await testApp().call("POST", "/jobs", {
      ...booking,
      businessId: ids.otherBusiness,
    });
    expect((await errorOf(res)).code).toBe("site_mismatch");
  });

  it("refuses a site from a business the user isn't in", async () => {
    const res = await testApp().call("POST", "/jobs", { ...booking, siteId: ids.otherSite });
    expect(res.status).toBe(404);
  });

  it("refuses a client-supplied price", async () => {
    const res = await testApp().call("POST", "/jobs", { ...booking, price: 1 });
    expect(JobDetail.parse(await res.json()).total?.amount).toBe(13000);
  });
});

describe("POST /jobs/:id/cancel", () => {
  async function booked() {
    const t = testApp();
    const job = JobDetail.parse(await (await t.call("POST", "/jobs", booking)).json());
    return { ...t, jobId: job.id };
  }

  it("cancels an unpaid job", async () => {
    const { call, jobId } = await booked();
    const res = await call("POST", `/jobs/${jobId}/cancel`, { reason: "Guest cancelled" });
    expect(res.status).toBe(200);
    expect(JobDetail.parse(await res.json()).status).toBe("cancelled");
  });

  it("sends paid jobs to support until refunds exist", async () => {
    const { call, deps, jobId } = await booked();
    deps.setJobStatus(jobId, "paid");
    expect((await errorOf(await call("POST", `/jobs/${jobId}/cancel`, { reason: "x" }))).code).toBe(
      "cancel_needs_refund",
    );
  });

  it("refuses once work has started", async () => {
    const { call, deps, jobId } = await booked();
    deps.setJobStatus(jobId, "in_progress");
    expect((await errorOf(await call("POST", `/jobs/${jobId}/cancel`, { reason: "x" }))).code).toBe(
      "cannot_cancel",
    );
  });

  it("needs a reason", async () => {
    const { call, jobId } = await booked();
    expect((await call("POST", `/jobs/${jobId}/cancel`, { reason: " " })).status).toBe(400);
  });
});

describe("GET /jobs", () => {
  it("404s for a business the user isn't in", async () => {
    const res = await testApp().call("GET", `/jobs?businessId=${ids.otherBusiness}`);
    expect(res.status).toBe(404);
  });

  it("validates status filters", async () => {
    expect((await testApp().call("GET", "/jobs?status=paid&status=bogus")).status).toBe(400);
  });
});
