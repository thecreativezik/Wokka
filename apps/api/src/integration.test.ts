/**
 * End-to-end against a real Supabase (this worktree's local stack). Skipped unless SUPABASE_URL
 * is set; run with `pnpm --filter @wokka/api test:integration`, which sets it from
 * `supabase status`. Uses the local test phone numbers from supabase/config.jsonc. Leaves its
 * rows behind (jobs are append-only by design); `pnpm supabase db reset --local` clears them.
 */
import {
  BusinessSummary,
  CatalogueResponse,
  JobDetail,
  ListJobsResponse,
  ListSitesResponse,
  QuoteResponse,
  Session,
  Site,
} from "@wokka/contracts";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { depsFromEnv } from "./deps";

const enabled = Boolean(process.env.SUPABASE_URL);

describe.skipIf(!enabled)("API against local Supabase", () => {
  const app = enabled ? createApp(depsFromEnv()) : null;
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
});
