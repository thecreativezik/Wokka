import type {
  JobStatus,
  ListOpsCustomersQuery,
  ListOpsCustomersResponse,
  ListOpsIncidentsQuery,
  ListOpsIncidentsResponse,
  ListOpsTaskersQuery,
  ListOpsTaskersResponse,
  OpsMoney,
  OpsOverview,
  StaffRole,
} from "@wokka/contracts";
import { createServiceClient, type DbConfig } from "@wokka/db";
import { maskPhone } from "../ops/can";

const ghs = (amount: number) => ({ amount, currency: "GHS" as const });
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Statuses where the customer has paid and the job counts toward GMV. */
const PAID: JobStatus[] = [
  "paid",
  "assigned",
  "in_progress",
  "completed",
  "confirmed",
  "paid_out",
  "disputed",
];
const DONE: JobStatus[] = ["completed", "confirmed", "paid_out"];

function fail(error: { message: string }): never {
  throw new Error(`database: ${error.message}`);
}
/**
 * Every row of a query, fetched 1000 at a time: the API caps each response at 1000 rows, so a
 * plain .limit() above that silently truncates.
 */
async function all<T>(
  run: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  max = 20_000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await run(from, from + 999);
    if (error) fail(error);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}
/** `all`, shaped like a single query result so it slots into Promise.all lists. */
const allRes = async <T>(
  run: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
) => ({ data: await all<T>(run), error: null });
const page = <T>(rows: T[], cursor: string | undefined, limit: number) => {
  const offset = cursor ? Number(cursor) || 0 : 0;
  const items = rows.slice(offset, offset + limit);
  return {
    items,
    total: rows.length,
    nextCursor: offset + limit < rows.length ? String(offset + limit) : null,
  };
};
const startOfDay = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const kindToType = (k: string | null) =>
  k === "customer" || k === "business_member"
    ? ("customer" as const)
    : k === "tasker" || k === "agency"
      ? ("tasker" as const)
      : k === "ops"
        ? ("staff" as const)
        : k === "agent"
          ? ("agent" as const)
          : ("system" as const);

type JobRow = {
  id: string;
  ref: string;
  status: JobStatus;
  scheduled_start: string;
  price_pesewas: number | null;
  commission_pesewas: number | null;
  is_demo: boolean;
  assigned_tasker_id: string | null;
  zone_id: string;
  sites: { name: string } | null;
  zones: { code: string; name: string } | null;
};
const jobRef = (j: Pick<JobRow, "id" | "ref" | "scheduled_start" | "sites" | "zones">) => ({
  id: j.id,
  ref: j.ref,
  siteName: j.sites?.name ?? "Unknown site",
  zone: j.zones ?? { code: "unknown", name: "Unknown" },
  scheduledStart: j.scheduled_start,
});

/**
 * Read side for the console's other areas. Aggregates in the API at demo scale; these become SQL
 * views (docs/ops-console-plan.md §4, reports) once volume needs it.
 */
export function createOpsAreasReader(config: DbConfig) {
  const db = createServiceClient(config);

  return {
    async overview(
      range: "today" | "week",
      now: Date,
      base: { openIncidents: number; noShowRisk: number },
      demo: boolean,
    ): Promise<OpsOverview> {
      const today = startOfDay(now);
      const span = range === "today" ? DAY : 7 * DAY;
      const to = new Date(today.getTime() + DAY);
      const from = new Date(to.getTime() - span);
      const prevFrom = new Date(from.getTime() - span);
      const cols =
        "id, ref, status, scheduled_start, price_pesewas, commission_pesewas, is_demo, assigned_tasker_id, zone_id, sites(name), zones(code, name)";
      const [allJobs, zonesRes, taskerZones, payouts, soonRes, disputedRes] = await Promise.all([
        all<JobRow>((a, b) =>
          db
            .from("jobs")
            .select(cols)
            .gte("scheduled_start", prevFrom.toISOString())
            .lt("scheduled_start", to.toISOString())
            .order("id")
            .range(a, b),
        ),
        db.from("zones").select("id, code, name").eq("enabled", true).order("name"),
        db
          .from("tasker_zones")
          .select("zone_id, taskers!inner(status)")
          .eq("taskers.status", "active"),
        db
          .from("payouts")
          .select("amount_pesewas, status")
          .in("status", ["pending", "processing", "failed"]),
        db
          .from("jobs")
          .select(cols)
          .in("status", ["paid", "assigned"])
          .gte("scheduled_start", now.toISOString())
          .lte("scheduled_start", new Date(now.getTime() + DAY).toISOString())
          .order("scheduled_start")
          .limit(30),
        db
          .from("jobs")
          .select(cols)
          .eq("status", "disputed")
          .order("scheduled_start", { ascending: false })
          .limit(10),
      ]);
      for (const r of [zonesRes, taskerZones, payouts, soonRes, disputedRes])
        if (r.error) fail(r.error);
      const inRange = (j: JobRow, a: Date, b: Date) => {
        const t = Date.parse(j.scheduled_start);
        return t >= a.getTime() && t < b.getTime();
      };
      const cur = allJobs.filter((j) => inRange(j, from, to));
      const prev = allJobs.filter((j) => inRange(j, prevFrom, from));
      const live = (xs: JobRow[]) =>
        xs.filter((j) => j.status !== "cancelled" && j.status !== "requested");
      const sum = (xs: JobRow[], f: (j: JobRow) => number) => xs.reduce((s, j) => s + f(j), 0);
      const gmv = (xs: JobRow[]) =>
        sum(
          xs.filter((j) => PAID.includes(j.status)),
          (j) => j.price_pesewas ?? 0,
        );
      const take = (xs: JobRow[]) =>
        sum(
          xs.filter((j) => PAID.includes(j.status)),
          (j) => j.commission_pesewas ?? 0,
        );

      const statuses = new Map<JobStatus, number>();
      for (const j of cur) statuses.set(j.status, (statuses.get(j.status) ?? 0) + 1);

      const activeByZone = new Map<string, number>();
      for (const tz of (taskerZones.data ?? []) as { zone_id: string }[])
        activeByZone.set(tz.zone_id, (activeByZone.get(tz.zone_id) ?? 0) + 1);

      const buckets = range === "today" ? 24 : 7;
      const step = span / buckets;
      const series = Array.from({ length: buckets }, (_, i) => {
        const a = new Date(from.getTime() + i * step);
        const b = new Date(a.getTime() + step);
        const xs = cur.filter((j) => inRange(j, a, b));
        return { at: a.toISOString(), jobs: live(xs).length, gmv: ghs(gmv(xs)) };
      });

      const soon = (soonRes.data ?? []) as unknown as JobRow[];
      const attention = [
        ...soon
          .filter((j) => Date.parse(j.scheduled_start) <= now.getTime() + 2 * HOUR)
          .map((j) => ({ ...jobRef(j), status: j.status, why: "no_show_risk" as const })),
        ...soon
          .filter(
            (j) => j.status === "paid" && Date.parse(j.scheduled_start) > now.getTime() + 2 * HOUR,
          )
          .map((j) => ({ ...jobRef(j), status: j.status, why: "needs_tasker" as const })),
        ...((disputedRes.data ?? []) as unknown as JobRow[]).map((j) => ({
          ...jobRef(j),
          status: j.status,
          why: "disputed" as const,
        })),
      ].slice(0, 10);

      return {
        range,
        from: from.toISOString(),
        to: to.toISOString(),
        jobs: { value: live(cur).length, previous: live(prev).length },
        completed: {
          value: cur.filter((j) => DONE.includes(j.status)).length,
          previous: prev.filter((j) => DONE.includes(j.status)).length,
        },
        cancelled: {
          value: cur.filter((j) => j.status === "cancelled").length,
          previous: prev.filter((j) => j.status === "cancelled").length,
        },
        gmv: { value: ghs(gmv(cur)), previous: ghs(gmv(prev)) },
        take: { value: ghs(take(cur)), previous: ghs(take(prev)) },
        payoutsOwed: ghs((payouts.data ?? []).reduce((s, p) => s + p.amount_pesewas, 0)),
        openIncidents: base.openIncidents,
        noShowRisk: base.noShowRisk,
        needsTasker: soon.filter((j) => j.status === "paid").length,
        byStatus: [...statuses]
          .map(([status, count]) => ({ status, count }))
          .sort((a, b) => b.count - a.count),
        zones: (zonesRes.data ?? []).map((z) => {
          const xs = cur.filter((j) => j.zone_id === z.id);
          return {
            zone: { code: z.code, name: z.name },
            jobs: live(xs).length,
            unassigned: xs.filter((j) => j.status === "paid").length,
            activeTaskers: activeByZone.get(z.id) ?? 0,
          };
        }),
        series,
        attention,
        simulated: demo,
      };
    },

    async incidents(query: ListOpsIncidentsQuery, now: Date): Promise<ListOpsIncidentsResponse> {
      const res = await allRes((a, b) =>
        db
          .from("incidents")
          .select(
            "id, kind, status, description, outcome, created_at, resolved_at, reporter_kind, reported_by, reporter:profiles!incidents_reported_by_fkey(full_name), " +
              "jobs(id, ref, status, scheduled_start, is_demo, sites(name), zones(code, name), businesses(name), customer:profiles!jobs_customer_user_id_fkey(full_name), taskers(profiles(full_name)))",
          )
          .order("created_at", { ascending: false })
          .range(a, b),
      );
      if (res.error) fail(res.error);
      type Row = {
        id: string;
        kind: ListOpsIncidentsResponse["items"][number]["kind"];
        status: ListOpsIncidentsResponse["items"][number]["status"];
        description: string;
        outcome: string | null;
        created_at: string;
        resolved_at: string | null;
        reporter_kind: string | null;
        reporter: { full_name: string | null } | null;
        jobs:
          | (Omit<
              JobRow,
              "price_pesewas" | "commission_pesewas" | "assigned_tasker_id" | "zone_id"
            > & {
              businesses: { name: string } | null;
              customer: { full_name: string | null } | null;
              taskers: { profiles: { full_name: string | null } | null } | null;
            })
          | null;
      };
      const rows = ((res.data ?? []) as unknown as Row[]).filter((r) => r.jobs);
      const due = (r: Row) =>
        r.kind === "damage" ? new Date(Date.parse(r.created_at) + 2 * DAY).toISOString() : null;
      const counts = {
        open: rows.filter((r) => r.status !== "resolved").length,
        damageDueSoon: rows.filter(
          (r) =>
            r.kind === "damage" &&
            r.status !== "resolved" &&
            Date.parse(r.created_at) + DAY < now.getTime(),
        ).length,
        resolved: rows.filter((r) => r.status === "resolved").length,
      };
      const filtered = rows
        .filter((r) =>
          query.status === "all"
            ? true
            : query.status === "open"
              ? r.status !== "resolved"
              : r.status === "resolved",
        )
        .filter((r) => !query.kind || r.kind === query.kind)
        // Open damage cases first, nearest deadline first; then newest.
        .sort((a, b) => {
          const da = a.status !== "resolved" ? due(a) : null;
          const dbb = b.status !== "resolved" ? due(b) : null;
          if (da && dbb) return da.localeCompare(dbb);
          if (da) return -1;
          if (dbb) return 1;
          return b.created_at.localeCompare(a.created_at);
        });
      const out = page(filtered, query.cursor, query.limit);
      return {
        ...out,
        items: out.items.map((r) => {
          const j = r.jobs as NonNullable<Row["jobs"]>;
          return {
            id: r.id,
            kind: r.kind,
            status: r.status,
            description: r.description,
            outcome: r.outcome,
            createdAt: r.created_at,
            resolvedAt: r.resolved_at,
            decisionDueAt: due(r),
            reporter: { type: kindToType(r.reporter_kind), name: r.reporter?.full_name ?? null },
            job: {
              ...jobRef(j),
              status: j.status,
              taskerName: j.taskers?.profiles?.full_name ?? null,
              customerName: j.businesses?.name ?? j.customer?.full_name ?? null,
            },
            simulated: j.is_demo,
          };
        }),
        counts,
      };
    },

    async taskers(
      query: ListOpsTaskersQuery,
      role: StaffRole,
      now: Date,
    ): Promise<ListOpsTaskersResponse> {
      const [res, ratings, upcoming, incidents] = await Promise.all([
        allRes((a, b) =>
          db
            .from("taskers")
            .select(
              "id, status, access_level, completed_jobs, created_at, is_demo, profiles(full_name, phone, photo_url), agencies(name), tasker_zones(zones(name)), tasker_skills(service_categories(name))",
            )
            .order("created_at", { ascending: false })
            .range(a, b),
        ),
        allRes((a, b) =>
          db
            .from("ratings")
            .select("score, jobs!inner(assigned_tasker_id)")
            .eq("direction", "customer_to_tasker")
            .range(a, b),
        ),
        allRes<{ assigned_tasker_id: string | null }>((a, b) =>
          db
            .from("jobs")
            .select("assigned_tasker_id")
            .eq("status", "assigned")
            .gte("scheduled_start", now.toISOString())
            .range(a, b),
        ),
        allRes((a, b) => db.from("incidents").select("jobs!inner(assigned_tasker_id)").range(a, b)),
      ]);
      for (const r of [res, ratings, upcoming, incidents]) if (r.error) fail(r.error);
      type Row = {
        id: string;
        status: ListOpsTaskersResponse["items"][number]["status"];
        access_level: number;
        completed_jobs: number;
        created_at: string;
        is_demo: boolean;
        profiles: {
          full_name: string | null;
          phone: string | null;
          photo_url: string | null;
        } | null;
        agencies: { name: string } | null;
        tasker_zones: { zones: { name: string } | null }[];
        tasker_skills: { service_categories: { name: string } | null }[];
      };
      const by = <T>(xs: T[], key: (x: T) => string | null | undefined) => {
        const m = new Map<string, T[]>();
        for (const x of xs) {
          const k = key(x);
          if (k) m.set(k, [...(m.get(k) ?? []), x]);
        }
        return m;
      };
      const ratingsBy = by(
        ratings.data as unknown as { score: number; jobs: { assigned_tasker_id: string | null } }[],
        (r) => r.jobs.assigned_tasker_id,
      );
      const upcomingBy = by(upcoming.data ?? [], (j) => j.assigned_tasker_id);
      const incidentsBy = by(
        incidents.data as unknown as { jobs: { assigned_tasker_id: string | null } }[],
        (i) => i.jobs.assigned_tasker_id,
      );
      const rows = (res.data ?? []) as unknown as Row[];
      const counts: Record<string, number> = { all: rows.length };
      for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
      const term = query.q?.toLowerCase();
      const filtered = rows
        .filter((r) =>
          query.status === "all"
            ? true
            : query.status === "pipeline"
              ? ["applicant", "vetting"].includes(r.status)
              : r.status === query.status,
        )
        .filter((r) => !term || (r.profiles?.full_name ?? "").toLowerCase().includes(term));
      const out = page(filtered, query.cursor, query.limit);
      return {
        ...out,
        items: out.items.map((r) => {
          const rs = ratingsBy.get(r.id) ?? [];
          return {
            id: r.id,
            name: r.profiles?.full_name ?? null,
            phone: maskPhone(r.profiles?.phone ?? null, role),
            photoUrl: r.profiles?.photo_url ?? null,
            status: r.status,
            accessLevel: r.access_level,
            completedJobs: r.completed_jobs,
            rating: rs.length
              ? Math.round((rs.reduce((s, x) => s + x.score, 0) / rs.length) * 10) / 10
              : null,
            ratingsCount: rs.length,
            incidents: incidentsBy.get(r.id)?.length ?? 0,
            upcomingJobs: upcomingBy.get(r.id)?.length ?? 0,
            zones: r.tasker_zones.map((z) => z.zones?.name).filter((n): n is string => !!n),
            skills: r.tasker_skills
              .map((s) => s.service_categories?.name)
              .filter((n): n is string => !!n),
            agency: r.agencies?.name ?? null,
            joinedAt: r.created_at,
            simulated: r.is_demo,
          };
        }),
        counts,
      };
    },

    async customers(
      query: ListOpsCustomersQuery,
      role: StaffRole,
    ): Promise<ListOpsCustomersResponse> {
      const [jobs, incidents] = await Promise.all([
        allRes((a, b) =>
          db
            .from("jobs")
            .select(
              "id, status, price_pesewas, scheduled_start, is_demo, site_id, business_id, customer_user_id, businesses(name), customer:profiles!jobs_customer_user_id_fkey(full_name, phone)",
            )
            .range(a, b),
        ),
        allRes<{ job_id: string }>((a, b) =>
          db.from("incidents").select("job_id").neq("status", "resolved").range(a, b),
        ),
      ]);
      if (jobs.error) fail(jobs.error);
      if (incidents.error) fail(incidents.error);
      type Row = {
        id: string;
        status: JobStatus;
        price_pesewas: number | null;
        scheduled_start: string;
        is_demo: boolean;
        site_id: string;
        business_id: string | null;
        customer_user_id: string;
        businesses: { name: string } | null;
        customer: { full_name: string | null; phone: string | null } | null;
      };
      const open = new Set((incidents.data ?? []).map((i) => i.job_id));
      const groups = new Map<string, Row[]>();
      for (const j of (jobs.data ?? []) as unknown as Row[]) {
        const key = j.business_id ?? j.customer_user_id;
        groups.set(key, [...(groups.get(key) ?? []), j]);
      }
      const term = query.q?.toLowerCase();
      const all = [...groups.entries()]
        .map(([id, xs]) => {
          const first = xs[0] as Row;
          const kind = first.business_id ? ("business" as const) : ("person" as const);
          return {
            id,
            kind,
            name:
              kind === "business"
                ? (first.businesses?.name ?? null)
                : (first.customer?.full_name ?? null),
            contactName: first.customer?.full_name ?? null,
            phone: maskPhone(first.customer?.phone ?? null, role),
            sites: new Set(xs.map((x) => x.site_id)).size,
            jobs: xs.filter((x) => x.status !== "cancelled").length,
            spent: ghs(
              xs
                .filter((x) => PAID.includes(x.status))
                .reduce((s, x) => s + (x.price_pesewas ?? 0), 0),
            ),
            lastJobAt:
              xs
                .map((x) => x.scheduled_start)
                .sort()
                .at(-1) ?? null,
            openIssues: xs.filter((x) => open.has(x.id)).length,
            simulated: xs.every((x) => x.is_demo),
          };
        })
        .filter((c) => query.kind === "all" || c.kind === query.kind)
        .filter(
          (c) => !term || [c.name, c.contactName].some((v) => v?.toLowerCase().includes(term)),
        )
        .sort((a, b) => (b.lastJobAt ?? "").localeCompare(a.lastJobAt ?? ""));
      return page(all, query.cursor, query.limit);
    },

    async money(demo: boolean): Promise<OpsMoney> {
      const jobCols = "id, ref, scheduled_start, sites(name), zones(code, name)";
      const [payments, payouts, refunds, ledger, commission] = await Promise.all([
        allRes((a, b) =>
          db
            .from("payments")
            .select(
              `id, amount_pesewas, status, method, created_at, paid_at, raw, jobs(${jobCols}), payer:profiles!payments_payer_user_id_fkey(full_name)`,
            )
            .order("created_at", { ascending: false })
            .range(a, b),
        ),
        allRes((a, b) =>
          db
            .from("payouts")
            .select(
              `id, amount_pesewas, status, kind, failure_reason, created_at, jobs(${jobCols}), taskers(profiles(full_name))`,
            )
            .order("created_at", { ascending: false })
            .range(a, b),
        ),
        allRes((a, b) =>
          db
            .from("refunds")
            .select(
              `id, amount_pesewas, from_tasker_pesewas, reason_code, status, simulated, created_at, jobs(${jobCols})`,
            )
            .order("created_at", { ascending: false })
            .range(a, b),
        ),
        db.rpc("ops_ledger_balances"),
        allRes<{ commission_pesewas: number | null }>((a, b) =>
          db
            .from("jobs")
            .select("commission_pesewas")
            .in("status", ["confirmed", "paid_out"])
            .range(a, b),
        ),
      ]);
      for (const r of [payments, payouts, refunds, ledger, commission]) if (r.error) fail(r.error);
      type J = Pick<JobRow, "id" | "ref" | "scheduled_start" | "sites" | "zones"> | null;
      const pays = (payments.data ?? []) as unknown as {
        id: string;
        amount_pesewas: number;
        status: OpsMoney["recentPayments"][number]["status"];
        method: string | null;
        created_at: string;
        paid_at: string | null;
        raw: { demo?: boolean } | null;
        jobs: J;
        payer: { full_name: string | null } | null;
      }[];
      const outs = (payouts.data ?? []) as unknown as {
        id: string;
        amount_pesewas: number;
        status: OpsMoney["recentPayouts"][number]["status"];
        kind: OpsMoney["recentPayouts"][number]["kind"];
        failure_reason: string | null;
        created_at: string;
        jobs: J;
        taskers: { profiles: { full_name: string | null } | null } | null;
      }[];
      const refs = (refunds.data ?? []) as unknown as {
        id: string;
        amount_pesewas: number;
        from_tasker_pesewas: number;
        reason_code: string;
        status: string;
        simulated: boolean;
        created_at: string;
        jobs: J;
      }[];
      const acct = (ledger.data ?? []) as {
        code: string;
        name: string;
        kind: string;
        balance_pesewas: number;
      }[];
      const prepay = acct.find((a) => a.code === "customer_prepayments");
      const payoutSum = (s: string[]) => {
        const xs = outs.filter((p) => s.includes(p.status));
        return { count: xs.length, amount: ghs(xs.reduce((t, p) => t + p.amount_pesewas, 0)) };
      };
      const ref = (j: J) => (j ? jobRef(j) : null);
      return {
        collected: ghs(
          pays
            .filter((p) => ["succeeded", "partially_refunded", "refunded"].includes(p.status))
            .reduce((s, p) => s + p.amount_pesewas, 0),
        ),
        refunded: ghs(
          refs.filter((r) => r.status !== "failed").reduce((s, r) => s + r.amount_pesewas, 0),
        ),
        // Liabilities carry credit (negative) balances; show what's held as a positive amount.
        prepaymentsHeld: ghs(-Number(prepay?.balance_pesewas ?? 0)),
        commissionEarned: ghs(
          (commission.data ?? []).reduce((s, j) => s + (j.commission_pesewas ?? 0), 0),
        ),
        payouts: {
          pending: payoutSum(["pending", "processing"]),
          paid: payoutSum(["paid"]),
          failed: payoutSum(["failed"]),
        },
        recentPayments: pays.slice(0, 12).map((p) => ({
          id: p.id,
          at: p.paid_at ?? p.created_at,
          amount: ghs(p.amount_pesewas),
          status: p.status,
          method: p.method,
          job: ref(p.jobs),
          payer: p.payer?.full_name ?? null,
          simulated: demo || Boolean(p.raw?.demo),
        })),
        recentPayouts: outs.slice(0, 12).map((p) => ({
          id: p.id,
          at: p.created_at,
          amount: ghs(p.amount_pesewas),
          status: p.status,
          kind: p.kind,
          failureReason: p.failure_reason,
          taskerName: p.taskers?.profiles?.full_name ?? null,
          job: ref(p.jobs),
        })),
        recentRefunds: refs.slice(0, 12).map((r) => ({
          id: r.id,
          at: r.created_at,
          amount: ghs(r.amount_pesewas),
          fromTasker: ghs(r.from_tasker_pesewas),
          reason: r.reason_code,
          status: r.status,
          job: ref(r.jobs),
          simulated: r.simulated,
        })),
        ledger: acct.map((a) => ({
          code: a.code,
          name: a.name,
          kind: a.kind,
          balancePesewas: Number(a.balance_pesewas),
        })),
        simulated: demo,
      };
    },
  };
}

export type OpsAreasReader = ReturnType<typeof createOpsAreasReader>;
