/**
 * End-to-end against a real Supabase (this worktree's local stack). Skipped unless SUPABASE_URL
 * is set; run with `pnpm --filter @wokka/api test:integration`, which sets it from
 * `supabase status`. Uses the local test phone numbers from supabase/config.jsonc. Leaves its
 * rows behind (jobs are append-only by design); `pnpm supabase db reset --local` clears them.
 */
import {
  AppConfig,
  BusinessSummary,
  CatalogueResponse,
  DemoSeedResponse,
  JobDetail,
  ListAuditResponse,
  ListControlsResponse,
  ListJobsResponse,
  ListOpsCustomersResponse,
  ListOpsIncidentsResponse,
  ListOpsJobsResponse,
  ListOpsTaskersResponse,
  ListSettingsResponse,
  ListSitesResponse,
  MeResponse,
  OpsCandidatesResponse,
  OpsCounts,
  OpsDemoSeedResponse,
  OpsJobDetail,
  OpsJobMutation,
  OpsMe,
  OpsMoney,
  OpsOverview,
  OpsRefundResponse,
  OpsSearchResponse,
  Payment,
  QuoteResponse,
  Session,
  SettingMutation,
  Site,
} from "@wokka/contracts";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { depsFromEnv } from "./deps";
import { fakeGateway } from "./test-support";

const enabled = Boolean(process.env.SUPABASE_URL);

describe.skipIf(!enabled)("API against local Supabase", () => {
  // Real database, fake payment provider (the Paystack account can't charge GHS yet).
  const provider = fakeGateway();
  let clock = new Date();
  const app = enabled
    ? createApp({ ...depsFromEnv(), gateway: provider.gateway, now: () => clock })
    : null;
  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    if (!app) throw new Error("integration tests need SUPABASE_URL");
    return app.request(path, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  const login = async (phone: string) => {
    expect((await call("POST", "/auth/otp", { phone })).status).toBe(202);
    const res = await call("POST", "/auth/verify", { phone, code: "123456" });
    expect(res.status).toBe(200);
    return Session.parse(await res.json()).accessToken;
  };

  // Two days ahead at 09:00 UTC, inside the booking window.
  const start = (dayOffset: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 2 + dayOffset);
    d.setUTCHours(9, 0, 0, 0);
    return d.toISOString();
  };

  let owner = "";
  let stranger = "";
  let business: BusinessSummary;
  let site: Site;
  let items: { rateItemId: string; quantity: number }[];

  beforeAll(async () => {
    owner = await login("+233200000001");
    stranger = await login("+233200000003");
    const res = await call(
      "POST",
      "/businesses",
      { name: `Integration Lets ${Date.now()}` },
      owner,
    );
    expect(res.status).toBe(201);
    business = BusinessSummary.parse(await res.json());

    const catalogue = CatalogueResponse.parse(await (await call("GET", "/catalogue")).json());
    const osu = catalogue.zones.find((z) => z.code === "osu");
    if (!osu) throw new Error("seed is missing the osu zone");
    const created = await call(
      "POST",
      `/businesses/${business.id}/sites`,
      { name: "Unit 3", zoneId: osu.id },
      owner,
    );
    expect(created.status).toBe(201);
    site = Site.parse(await created.json());

    const cleaning = CatalogueResponse.parse(
      await (await call("GET", `/catalogue?zoneId=${osu.id}`)).json(),
    ).categories.find((c) => c.code === "cleaning_regular");
    const byCode = new Map(cleaning?.items.map((i) => [i.code, i.id]));
    items = [
      { rateItemId: byCode.get("standard_room") ?? "", quantity: 3 },
      { rateItemId: byCode.get("standard_bathroom") ?? "", quantity: 2 },
    ];
  });

  it("lists the owner's sites and hides them from others", async () => {
    const mine = ListSitesResponse.parse(
      await (await call("GET", `/businesses/${business.id}/sites`, undefined, owner)).json(),
    );
    expect(mine.items.map((s) => s.id)).toEqual([site.id]);
    expect(
      (await call("GET", `/businesses/${business.id}/sites`, undefined, stranger)).status,
    ).toBe(404);
  });

  it("quotes and books at the same price, then shows the job to the owner only", async () => {
    const request = {
      categoryCode: "cleaning_regular",
      siteId: site.id,
      scheduledStart: start(0),
      items,
    };
    const quote = QuoteResponse.parse(await (await call("POST", "/quotes", request, owner)).json());
    expect(quote.total.amount).toBe(26000);

    const booked = await call(
      "POST",
      "/jobs",
      { ...request, customerNotes: "Gate code 4411" },
      owner,
    );
    expect(booked.status).toBe(201);
    const job = JobDetail.parse(await booked.json());
    expect(job).toMatchObject({ status: "quoted", businessId: business.id, total: quote.total });
    expect(job.lines.map((l) => l.total.amount)).toEqual(quote.lines.map((l) => l.total.amount));
    expect(job.events).toEqual([
      expect.objectContaining({ toStatus: "quoted", actorKind: "business_member" }),
    ]);

    expect((await call("GET", `/jobs/${job.id}`, undefined, owner)).status).toBe(200);
    expect((await call("GET", `/jobs/${job.id}`, undefined, stranger)).status).toBe(404);
    expect(
      (await call("POST", `/jobs/${job.id}/cancel`, { reason: "nope" }, stranger)).status,
    ).toBe(404);
    expect((await call("POST", "/jobs", request, stranger)).status).toBe(404);

    const cancelled = await call(
      "POST",
      `/jobs/${job.id}/cancel`,
      { reason: "Guest cancelled" },
      owner,
    );
    expect(cancelled.status).toBe(200);
    const after = JobDetail.parse(await cancelled.json());
    expect(after.status).toBe("cancelled");
    expect(after.events.at(-1)).toMatchObject({
      fromStatus: "quoted",
      toStatus: "cancelled",
      reason: "Guest cancelled",
    });
  });

  it("pages through jobs with a cursor in both directions", async () => {
    for (const day of [1, 2, 3]) {
      const res = await call(
        "POST",
        "/jobs",
        { categoryCode: "cleaning_regular", siteId: site.id, scheduledStart: start(day), items },
        owner,
      );
      expect(res.status).toBe(201);
    }
    const base = `/jobs?businessId=${business.id}&status=quoted&limit=2`;
    for (const order of ["asc", "desc"] as const) {
      const first = ListJobsResponse.parse(
        await (await call("GET", `${base}&order=${order}`, undefined, owner)).json(),
      );
      expect(first.items).toHaveLength(2);
      expect(first.nextCursor).not.toBeNull();
      const second = ListJobsResponse.parse(
        await (
          await call("GET", `${base}&order=${order}&cursor=${first.nextCursor}`, undefined, owner)
        ).json(),
      );
      expect(second.items).toHaveLength(1);
      expect(second.nextCursor).toBeNull();
      const starts = [...first.items, ...second.items].map((j) => j.scheduledStart);
      const sorted = [...starts].sort();
      expect(starts).toEqual(order === "asc" ? sorted : sorted.reverse());
    }
  });

  it("takes a mobile money payment and marks the job paid", async () => {
    clock = new Date();
    const request = {
      categoryCode: "cleaning_regular",
      siteId: site.id,
      scheduledStart: start(5),
      items,
    };
    const job = JobDetail.parse(await (await call("POST", "/jobs", request, owner)).json());

    const pay = { method: "mobile_money", phone: "+233551234987", network: "mtn" };
    const res = await call("POST", `/jobs/${job.id}/pay`, pay, owner);
    expect(res.status).toBe(202);
    const payment = Payment.parse(await res.json());
    expect(payment).toMatchObject({
      status: "pending",
      nextAction: "approve_on_phone",
      amount: job.total,
    });
    expect((await call("GET", `/payments/${payment.id}`, undefined, stranger)).status).toBe(404);
    expect((await call("POST", `/jobs/${job.id}/pay`, pay, stranger)).status).toBe(404);

    clock = new Date(clock.getTime() + 10_000);
    provider.nextVerify = {
      status: "succeeded",
      amountPesewas: job.total?.amount ?? 0,
      currency: "GHS",
      feePesewas: 507,
      paidAt: clock.toISOString(),
      message: "Approved",
      raw: { gateway_response: "Approved" },
    };
    const polled = Payment.parse(
      await (await call("GET", `/payments/${payment.id}`, undefined, owner)).json(),
    );
    expect(polled.status).toBe("succeeded");

    const paid = JobDetail.parse(
      await (await call("GET", `/jobs/${job.id}`, undefined, owner)).json(),
    );
    expect(paid.status).toBe("paid");
    expect(paid.events.at(-1)).toMatchObject({
      fromStatus: "quoted",
      toStatus: "paid",
      actorKind: "system",
    });

    const cancel = await call("POST", `/jobs/${job.id}/cancel`, { reason: "changed mind" }, owner);
    expect(cancel.status).toBe(422);
  });

  describe("demo mode", () => {
    // Untouched demo dependencies: demo login and the demo payment provider.
    const demoApp = enabled ? createApp(depsFromEnv()) : null;
    const demoCall = (method: string, path: string, body?: unknown, token?: string) => {
      if (!demoApp) throw new Error("integration tests need SUPABASE_URL");
      return demoApp.request(path, {
        method,
        headers: {
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    };
    const randomGhanaPhone = () =>
      `+23353${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;

    it("reports itself in /config", async () => {
      const config = AppConfig.parse(await (await demoCall("GET", "/config")).json());
      expect(config.demoMode).toBe(true);
      expect(config.demo?.otpCode).toBe("123456");
    });

    it("logs in any Ghana number with the demo code, and only that code", async () => {
      const phone = randomGhanaPhone();
      expect((await demoCall("POST", "/auth/otp", { phone })).status).toBe(202);
      expect((await demoCall("POST", "/auth/verify", { phone, code: "000000" })).status).toBe(401);
      const first = Session.parse(
        await (await demoCall("POST", "/auth/verify", { phone, code: "123456" })).json(),
      );
      const again = Session.parse(
        await (await demoCall("POST", "/auth/verify", { phone, code: "123456" })).json(),
      );
      const me = MeResponse.parse(
        await (await demoCall("GET", "/me", undefined, again.accessToken)).json(),
      );
      expect(me.user.phone).toBe(phone);
      expect(first.accessToken).not.toBe("");
      expect((await demoCall("POST", "/auth/otp", { phone: "+2348012345678" })).status).toBe(422);
    });

    it("walks a job from booking to confirmed with a rating", async () => {
      const phone = randomGhanaPhone();
      await demoCall("POST", "/auth/otp", { phone });
      const token = Session.parse(
        await (await demoCall("POST", "/auth/verify", { phone, code: "123456" })).json(),
      ).accessToken;
      const biz = BusinessSummary.parse(
        await (await demoCall("POST", "/businesses", { name: "Demo walk" }, token)).json(),
      );
      const s = Site.parse(
        await (
          await demoCall(
            "POST",
            `/businesses/${biz.id}/sites`,
            { name: "Flat 1", zoneId: site.zone?.id },
            token,
          )
        ).json(),
      );
      const request = {
        categoryCode: "cleaning_regular",
        siteId: s.id,
        scheduledStart: start(4),
        items,
      };
      const job = JobDetail.parse(await (await demoCall("POST", "/jobs", request, token)).json());

      const failed = Payment.parse(
        await (
          await demoCall(
            "POST",
            `/jobs/${job.id}/pay`,
            { method: "mobile_money", phone: "+233200000000", network: "mtn" },
            token,
          )
        ).json(),
      );
      expect(failed.status).toBe("failed");
      const pending = Payment.parse(
        await (
          await demoCall(
            "POST",
            `/jobs/${job.id}/pay`,
            { method: "mobile_money", phone: "+233551234987", network: "mtn" },
            token,
          )
        ).json(),
      );
      expect(pending).toMatchObject({ status: "pending", nextAction: "approve_on_phone" });
      await new Promise((r) => setTimeout(r, 5_500));
      expect(
        Payment.parse(
          await (await demoCall("GET", `/payments/${pending.id}`, undefined, token)).json(),
        ).status,
      ).toBe("succeeded");

      const act = async (action: string) => {
        return JobDetail.parse(
          await (await demoCall("POST", `/demo/jobs/${job.id}/actions`, { action }, token)).json(),
        );
      };
      expect((await act("assign")).tasker?.name).toBe("Ama Mensah");
      const replaced = await act("no_show");
      expect(replaced.tasker?.name).toBe("Kojo Asante");
      expect(replaced.incidents).toEqual([
        expect.objectContaining({ kind: "no_show", status: "resolved" }),
      ]);
      const arrived = await act("check_in");
      expect(arrived).toMatchObject({ status: "in_progress" });
      expect(arrived.arrivedAt).not.toBeNull();
      const done = await act("complete");
      expect(done.status).toBe("completed");
      expect(done.photos.map((p) => p.kind)).toEqual(["before", "before", "after", "after"]);
      expect(done.autoConfirmAt).not.toBeNull();
      expect(
        (await demoCall("POST", `/demo/jobs/${job.id}/actions`, { action: "assign" }, token))
          .status,
      ).toBe(422);

      const confirmed = JobDetail.parse(
        await (
          await demoCall("POST", `/jobs/${job.id}/confirm`, { rating: 5, comment: "Great" }, token)
        ).json(),
      );
      expect(confirmed).toMatchObject({
        status: "confirmed",
        rating: { score: 5, comment: "Great" },
      });
      expect(
        (await demoCall("POST", `/demo/jobs/${job.id}/actions`, { action: "assign" }, stranger))
          .status,
      ).toBe(404);
    }, 30_000);

    it("reports an issue on a finished job", async () => {
      const job = JobDetail.parse(
        await (
          await call(
            "POST",
            "/jobs",
            { categoryCode: "cleaning_regular", siteId: site.id, scheduledStart: start(6), items },
            owner,
          )
        ).json(),
      );
      // Mark paid through the fake provider used by `app`, then drive it with demo actions.
      const pay = Payment.parse(
        await (
          await call(
            "POST",
            `/jobs/${job.id}/pay`,
            { method: "mobile_money", phone: "+233551234987", network: "mtn" },
            owner,
          )
        ).json(),
      );
      clock = new Date(Date.now() + 10_000);
      provider.nextVerify = {
        ...provider.nextVerify,
        status: "succeeded",
        amountPesewas: job.total?.amount ?? 0,
        paidAt: clock.toISOString(),
      };
      await call("GET", `/payments/${pay.id}`, undefined, owner);
      for (const action of ["assign", "check_in", "complete"]) {
        expect(
          (await demoCall("POST", `/demo/jobs/${job.id}/actions`, { action }, owner)).status,
        ).toBe(200);
      }
      expect(
        (await call("POST", `/jobs/${job.id}/issues`, { description: "too short" }, owner)).status,
      ).toBe(400);
      const res = await call(
        "POST",
        `/jobs/${job.id}/issues`,
        { kind: "damage", description: "A vase in the lounge was chipped." },
        owner,
      );
      expect(res.status).toBe(201);
      const disputed = JobDetail.parse(await res.json());
      expect(disputed.status).toBe("disputed");
      expect(disputed.incidents.at(-1)).toMatchObject({ kind: "damage", status: "open" });
      expect((await call("POST", `/jobs/${job.id}/confirm`, { rating: 4 }, owner)).status).toBe(
        422,
      );
    }, 30_000);

    it("seeds a week of demo data for the caller", async () => {
      const phone = randomGhanaPhone();
      await demoCall("POST", "/auth/otp", { phone });
      const token = Session.parse(
        await (await demoCall("POST", "/auth/verify", { phone, code: "123456" })).json(),
      ).accessToken;
      const res = await demoCall("POST", "/demo/seed", undefined, token);
      expect(res.status).toBe(201);
      const seeded = DemoSeedResponse.parse(await res.json());
      expect(seeded.siteIds).toHaveLength(4);
      expect(seeded.jobIds).toHaveLength(11);
      const jobs = ListJobsResponse.parse(
        await (
          await demoCall(
            "GET",
            `/jobs?businessId=${seeded.businessId}&limit=50&order=asc`,
            undefined,
            token,
          )
        ).json(),
      );
      expect(new Set(jobs.items.map((j) => j.status))).toEqual(
        new Set([
          "confirmed",
          "disputed",
          "completed",
          "in_progress",
          "assigned",
          "paid",
          "quoted",
          "cancelled",
        ]),
      );
      const sites = ListSitesResponse.parse(
        await (
          await demoCall("GET", `/businesses/${seeded.businessId}/sites`, undefined, token)
        ).json(),
      );
      expect(sites.items).toHaveLength(4);
    }, 60_000);
  });

  describe("operations console", () => {
    const opsApp = enabled ? createApp(depsFromEnv()) : null;
    const opsCall = (method: string, path: string, body?: unknown, token?: string) => {
      if (!opsApp) throw new Error("integration tests need SUPABASE_URL");
      return opsApp.request(path, {
        method,
        headers: {
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    };

    it("runs a staff session: join, 2FA, settings with audit, controls, counts", async () => {
      const phone = `+23324${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
      await opsCall("POST", "/auth/otp", { phone });
      const token = Session.parse(
        await (await opsCall("POST", "/auth/verify", { phone, code: "123456" })).json(),
      ).accessToken;

      expect((await opsCall("GET", "/ops/me", undefined, token)).status).toBe(403);
      const joined = OpsMe.parse(
        await (await opsCall("POST", "/ops/demo/join", { role: "finance" }, token)).json(),
      );
      expect(joined).toMatchObject({
        role: "finance",
        twoFactor: { verified: false, method: "demo" },
      });
      expect((await opsCall("GET", "/ops/settings", undefined, token)).status).toBe(401);
      expect((await opsCall("POST", "/ops/auth/2fa", { code: "123456" }, token)).status).toBe(200);

      const settings = ListSettingsResponse.parse(
        await (await opsCall("GET", "/ops/settings", undefined, token)).json(),
      );
      const hold = settings.items.find((x) => x.key === "quote.hold_minutes");
      expect(hold?.placeholder !== undefined).toBe(true);
      if (!hold) throw new Error("quote.hold_minutes missing");
      const saved = SettingMutation.parse(
        await (
          await opsCall(
            "POST",
            "/ops/settings/quote.hold_minutes",
            { value: 50, expectedVersion: hold.version, reason: { code: "experiment" } },
            token,
          )
        ).json(),
      );
      // Put it back: this local database is shared with the web app.
      const restored = SettingMutation.parse(
        await (
          await opsCall(
            "POST",
            "/ops/settings/quote.hold_minutes",
            {
              value: hold.value,
              expectedVersion: saved.item.version,
              reason: { code: "correction", note: "integration test restore" },
            },
            token,
          )
        ).json(),
      );
      expect(restored.item.value).toBe(hold.value);

      // Finance can't read the audit log; a super admin can.
      expect((await opsCall("GET", "/ops/audit", undefined, token)).status).toBe(403);
      await opsCall("POST", "/ops/demo/join", { role: "super_admin" }, token);
      const audit = ListAuditResponse.parse(
        await (
          await opsCall(
            "GET",
            "/ops/audit?entityType=setting&entityId=quote.hold_minutes&limit=2",
            undefined,
            token,
          )
        ).json(),
      );
      expect(audit.items[0]).toMatchObject({
        id: restored.auditId,
        reason: { code: "correction" },
      });
      expect(audit.items[1]?.changes[0]).toMatchObject({ field: "quote.hold_minutes", after: 50 });
      expect(audit.total).toBeGreaterThanOrEqual(2);

      const controls = ListControlsResponse.parse(
        await (await opsCall("GET", "/ops/controls", undefined, token)).json(),
      );
      expect(controls.demoMode).toBe(true);
      expect(controls.items.find((c) => c.key === "switch.agent_off")?.enforced).toBe(false);

      const counts = OpsCounts.parse(
        await (await opsCall("GET", "/ops/counts", undefined, token)).json(),
      );
      expect(counts.handoversWaiting).toBeNull();

      const seeded = OpsDemoSeedResponse.parse(
        await (await opsCall("POST", "/ops/demo/seed", undefined, token)).json(),
      );
      expect(seeded.created.businesses).toBe(seeded.alreadySeeded ? 0 : 6);
    }, 120_000);
  });

  describe("operations console: jobs", () => {
    const app2 = enabled ? createApp(depsFromEnv()) : null;
    const req = (
      method: string,
      path: string,
      body?: unknown,
      token?: string,
      extra: Record<string, string> = {},
    ) => {
      if (!app2) throw new Error("integration tests need SUPABASE_URL");
      return app2.request(path, {
        method,
        headers: {
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...extra,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    };
    /** A fresh demo staff session with the given role, 2FA passed. */
    const staffSession = async (role: string) => {
      const phone = `+23325${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
      await req("POST", "/auth/otp", { phone });
      const token = Session.parse(
        await (await req("POST", "/auth/verify", { phone, code: "123456" })).json(),
      ).accessToken;
      await req("POST", "/ops/demo/join", { role }, token);
      await req("POST", "/ops/auth/2fa", { code: "123456" }, token);
      return token;
    };

    it("lists, searches and filters every job; shows WK-48213's whole story", async () => {
      const ops = await staffSession("ops");
      await req("POST", "/ops/demo/seed", undefined, await staffSession("super_admin"));

      const all = ListOpsJobsResponse.parse(
        await (await req("GET", "/ops/jobs?limit=10", undefined, ops)).json(),
      );
      expect(all.total).toBeGreaterThan(150);
      expect(all.items).toHaveLength(10);
      expect(all.nextCursor).toBe("10");
      const page2 = ListOpsJobsResponse.parse(
        await (await req("GET", "/ops/jobs?limit=10&cursor=10", undefined, ops)).json(),
      );
      expect(page2.items[0]?.id).not.toBe(all.items[0]?.id);

      const byCode = ListOpsJobsResponse.parse(
        await (await req("GET", "/ops/jobs?q=WK-48213", undefined, ops)).json(),
      );
      expect(byCode.items.map((j) => j.ref)).toEqual(["WK-48213"]);
      const byName = ListOpsJobsResponse.parse(
        await (await req("GET", "/ops/jobs?q=Osu%20Short%20Lets&limit=100", undefined, ops)).json(),
      );
      expect(byName.items.length).toBeGreaterThanOrEqual(6);
      const incidents = ListOpsJobsResponse.parse(
        await (await req("GET", "/ops/jobs?flag=open_incident&limit=100", undefined, ops)).json(),
      );
      expect(incidents.total).toBeGreaterThan(0);
      expect(incidents.items.every((j) => j.flags.includes("open_incident"))).toBe(true);
      const disputed = ListOpsJobsResponse.parse(
        await (await req("GET", "/ops/jobs?status=disputed&limit=100", undefined, ops)).json(),
      );
      expect(disputed.items.every((j) => j.status === "disputed")).toBe(true);

      const id = byCode.items[0]?.id ?? "";
      const detail = OpsJobDetail.parse(
        await (await req("GET", `/ops/jobs/${id}`, undefined, ops)).json(),
      );
      expect(detail.header).toMatchObject({
        ref: "WK-48213",
        status: "confirmed",
        simulated: true,
        tasker: { name: "Ama Mensah" },
        money: {
          price: { amount: 38000 },
          taskerPayout: { amount: 31350 },
          paid: { amount: 38000 },
        },
      });
      expect(
        Object.fromEntries(detail.header.lines.map((l) => [l.description, l.quantity])),
      ).toMatchObject({
        "Standard clean, per room": 3,
        Bathroom: 2,
        Kitchen: 1,
        "Change bed linen": 2,
        "Inside the fridge": 1,
      });
      expect(detail.header.customer.phone).toMatch(/•• •••/);
      const kinds = new Set(detail.timeline.map((t) => t.kind));
      for (const k of ["event", "payment", "photo", "checkin", "rating", "payout"])
        expect(kinds.has(k as never)).toBe(true);
      const times = detail.timeline.map((t) => t.at);
      expect(times).toEqual([...times].sort());
      expect(detail.can.refund).toMatchObject({ allowed: false });
      expect(detail.can.note).toEqual({ allowed: true });

      const finance = await staffSession("finance");
      const asFinance = OpsJobDetail.parse(
        await (await req("GET", `/ops/jobs/${id}`, undefined, finance)).json(),
      );
      expect(asFinance.can.refund).toEqual({ allowed: true });
      expect(asFinance.header.customer.phone).toMatch(/^\+233\d{9}$/);
    }, 120_000);

    it("dispatches, notes, refunds, reprices and cancels through audited actions", async () => {
      const ops = await staffSession("ops");
      const finance = await staffSession("finance");
      // A customer's own demo week, so the shared demo marketplace stays as it is.
      const phone = `+23324${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
      await req("POST", "/auth/otp", { phone });
      const customer = Session.parse(
        await (await req("POST", "/auth/verify", { phone, code: "123456" })).json(),
      ).accessToken;
      const seed = DemoSeedResponse.parse(
        await (await req("POST", "/demo/seed", undefined, customer)).json(),
      );
      const mine = ListOpsJobsResponse.parse(
        await (
          await req("GET", `/ops/jobs?businessId=${seed.businessId}&limit=50`, undefined, ops)
        ).json(),
      );
      const find = (status: string) => {
        const j = mine.items.find((x) => x.status === status);
        if (!j) throw new Error(`demo week has no ${status} job`);
        return j;
      };
      const paid = find("paid");
      const completed = find("completed");
      const quoted = find("quoted");

      const ranked = OpsCandidatesResponse.parse(
        await (await req("GET", `/ops/jobs/${paid.id}/candidates`, undefined, ops)).json(),
      );
      const [first, second] = ranked.items;
      if (!first || !second) throw new Error("need two candidates");

      const assigned = OpsJobMutation.parse(
        await (
          await req("POST", `/ops/jobs/${paid.id}/assign`, { taskerId: first.taskerId }, ops)
        ).json(),
      );
      expect(assigned.item.header.status).toBe("assigned");
      expect(assigned.auditId).toBeGreaterThan(0);
      expect(
        assigned.item.timeline.some((t) => t.kind === "audit" && t.action === "job.assign"),
      ).toBe(true);
      expect(assigned.item.can.assign?.allowed).toBe(false);
      const twice = await req(
        "POST",
        `/ops/jobs/${paid.id}/assign`,
        { taskerId: second.taskerId },
        ops,
      );
      expect(twice.status).toBe(409);

      const moved = OpsJobMutation.parse(
        await (
          await req(
            "POST",
            `/ops/jobs/${paid.id}/reassign`,
            { taskerId: second.taskerId, reason: { code: "better_fit", note: "lives closer" } },
            ops,
          )
        ).json(),
      );
      expect(moved.item.header.tasker?.id).toBe(second.taskerId);

      const noted = OpsJobMutation.parse(
        await (
          await req("POST", `/ops/jobs/${paid.id}/notes`, { body: "Called the site manager" }, ops)
        ).json(),
      );
      const note = noted.item.timeline.find((t) => t.kind === "note");
      expect(note?.kind === "note" && note.body).toBe("Called the site manager");

      // Ops can't refund (finance can), and money actions need an Idempotency-Key.
      const amount = { amount: 2000, currency: "GHS" };
      expect(
        (
          await req(
            "POST",
            `/ops/jobs/${completed.id}/refund`,
            { amount, reason: { code: "quality" } },
            ops,
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await req(
            "POST",
            `/ops/jobs/${paid.id}/cancel`,
            { reason: { code: "customer_request" } },
            ops,
          )
        ).status,
      ).toBe(400);

      const cancelled = OpsJobMutation.parse(
        await (
          await req(
            "POST",
            `/ops/jobs/${paid.id}/cancel`,
            { reason: { code: "customer_request" } },
            ops,
            {
              "idempotency-key": `cancel-${paid.id}`,
            },
          )
        ).json(),
      );
      expect(cancelled.item.header.status).toBe("cancelled");
      expect(cancelled.item.header.money.refunded.amount).toBe(
        cancelled.item.header.money.paid.amount,
      );

      const dry = OpsRefundResponse.parse(
        await (
          await req(
            "POST",
            `/ops/jobs/${completed.id}/refund?dryRun=1`,
            { amount, reason: { code: "quality" } },
            finance,
          )
        ).json(),
      );
      expect(dry.item).toBeNull();
      expect(dry.preview.fromTasker.amount + dry.preview.fromCommission.amount).toBe(2000);
      expect(dry.preview.fromTasker.amount).toBeGreaterThan(0);
      const refund = () =>
        req(
          "POST",
          `/ops/jobs/${completed.id}/refund`,
          { amount, reason: { code: "quality" } },
          finance,
          {
            "idempotency-key": `refund-${completed.id}`,
          },
        );
      const r1 = OpsRefundResponse.parse(await (await refund()).json());
      const r2 = OpsRefundResponse.parse(await (await refund()).json());
      expect(r2.auditId).toBe(r1.auditId);
      expect(r2.item?.header.money.refunded.amount).toBe(2000);

      const repriced = OpsJobMutation.parse(
        await (
          await req(
            "POST",
            `/ops/jobs/${quoted.id}/adjust-price`,
            {
              price: { amount: 50000, currency: "GHS" },
              reason: { code: "extra_work", note: "two extra rooms" },
            },
            finance,
          )
        ).json(),
      );
      expect(repriced.item.header.money.price?.amount).toBe(50000);
    }, 120_000);

    it("reads the overview, incidents, taskers, customers and money", async () => {
      const ops = await staffSession("ops");
      const get = async (path: string) => {
        const res = await req("GET", path, undefined, ops);
        expect(res.status, path).toBe(200);
        return res.json();
      };
      const today = OpsOverview.parse(await get("/ops/overview?range=today"));
      expect(today.series).toHaveLength(24);
      expect(today.zones.length).toBeGreaterThan(0);
      const week = OpsOverview.parse(await get("/ops/overview?range=week"));
      expect(week.series).toHaveLength(7);
      expect(week.jobs.value).toBeGreaterThanOrEqual(today.jobs.value);

      const open = ListOpsIncidentsResponse.parse(await get("/ops/incidents"));
      expect(open.items.every((i) => i.status !== "resolved")).toBe(true);
      expect(open.counts.open).toBe(open.total);
      const damage = ListOpsIncidentsResponse.parse(
        await get("/ops/incidents?status=all&kind=damage"),
      );
      expect(damage.items.every((i) => i.kind === "damage" && i.decisionDueAt)).toBe(true);

      const taskers = ListOpsTaskersResponse.parse(await get("/ops/taskers?limit=100"));
      expect(taskers.items.find((t) => t.name === "Ama Mensah")?.status).toBe("active");
      const pipeline = ListOpsTaskersResponse.parse(await get("/ops/taskers?status=pipeline"));
      expect(pipeline.items.every((t) => ["applicant", "vetting"].includes(t.status))).toBe(true);

      const customers = ListOpsCustomersResponse.parse(
        await get("/ops/customers?kind=business&q=Osu"),
      );
      expect(customers.items.some((c) => c.name === "Osu Short Lets")).toBe(true);

      const money = OpsMoney.parse(await get("/ops/money"));
      expect(money.ledger.reduce((s, a) => s + a.balancePesewas, 0)).toBe(0);
      expect(money.collected.amount).toBeGreaterThan(0);
    }, 120_000);

    it("ranks candidates for a paid job and searches across jobs and people", async () => {
      const ops = await staffSession("ops");
      const paid = ListOpsJobsResponse.parse(
        await (await req("GET", "/ops/jobs?status=paid&limit=1", undefined, ops)).json(),
      );
      const jobId = paid.items[0]?.id;
      if (!jobId) throw new Error("seed has no paid job");
      const ranked = OpsCandidatesResponse.parse(
        await (await req("GET", `/ops/jobs/${jobId}/candidates`, undefined, ops)).json(),
      );
      expect(ranked.total).toBeGreaterThan(5);
      const scores = ranked.items.map((c) => c.score);
      expect(scores).toEqual([...scores].sort((a, b) => b - a));
      expect(ranked.items[0]?.reasons.length).toBeGreaterThan(0);
      expect(ranked.items[0]?.zoneMatch).toBe(true);

      const found = OpsSearchResponse.parse(
        await (await req("GET", "/ops/search?q=48213", undefined, ops)).json(),
      );
      expect(found.jobs.map((j) => j.ref)).toContain("WK-48213");
      const ama = OpsSearchResponse.parse(
        await (await req("GET", "/ops/search?q=Ama%20Mensah", undefined, ops)).json(),
      );
      expect(ama.people.find((p) => p.name === "Ama Mensah")?.roles).toContain("tasker");
      const biz = OpsSearchResponse.parse(
        await (await req("GET", "/ops/search?q=Labone%20Dental", undefined, ops)).json(),
      );
      expect(biz.businesses.map((b) => b.name)).toContain("Labone Dental Clinic");
    }, 120_000);
  });
});
