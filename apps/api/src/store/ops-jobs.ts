import type {
  JobFlag,
  ListOpsJobsQuery,
  ListOpsJobsResponse,
  OpsCandidate,
  OpsJobDetail,
  OpsSearchResponse,
  StaffRole,
  TimelineActor,
  TimelineItem,
} from "@wokka/contracts";
import { createServiceClient, type DbConfig } from "@wokka/db";
import { maskPhone } from "../ops/can";

const ghs = (amount: number) => ({ amount, currency: "GHS" as const });

function fail(error: { message: string }): never {
  throw new Error(`database: ${error.message}`);
}

const LIST_COLUMNS =
  "id, ref, status, scheduled_start, created_at, price_pesewas, is_demo, business_id, customer_user_id, assigned_tasker_id, " +
  "service_categories(code, name), zones(code, name), sites(id, name), businesses(id, name), " +
  "customer:profiles!jobs_customer_user_id_fkey(full_name, phone), taskers(id, profiles(full_name))";

type ListRow = {
  id: string;
  ref: string;
  status: OpsJobDetail["header"]["status"];
  scheduled_start: string;
  created_at: string;
  price_pesewas: number | null;
  is_demo: boolean;
  business_id: string | null;
  customer_user_id: string;
  assigned_tasker_id: string | null;
  service_categories: { code: string; name: string } | null;
  zones: { code: string; name: string } | null;
  sites: { id: string; name: string } | null;
  businesses: { id: string; name: string } | null;
  customer: { full_name: string | null; phone: string | null } | null;
  taskers: { id: string; profiles: { full_name: string | null } | null } | null;
};

/** The console's read side for jobs. Service role: staff see everything; the API checks roles. */
export function createOpsJobsReader(config: DbConfig) {
  const db = createServiceClient(config);

  async function profileIdsMatching(q: string) {
    const digits = q.replace(/\D/g, "");
    const filters = [`full_name.ilike.%${q.replace(/[%,()]/g, "")}%`];
    if (digits.length >= 4) filters.push(`phone.ilike.%${digits}%`);
    const { data, error } = await db.from("profiles").select("id").or(filters.join(",")).limit(200);
    if (error) fail(error);
    return data.map((p) => p.id);
  }

  async function flagsFor(
    rows: { id: string; status: string; scheduled_start: string }[],
    now: Date,
  ) {
    const ids = rows.map((r) => r.id);
    const flags = new Map<string, JobFlag[]>(ids.map((id) => [id, []]));
    if (ids.length === 0) return flags;
    const [incidents, failed] = await Promise.all([
      db.from("incidents").select("job_id").in("job_id", ids).neq("status", "resolved"),
      db.from("payments").select("job_id").in("job_id", ids).eq("status", "failed"),
    ]);
    if (incidents.error) fail(incidents.error);
    if (failed.error) fail(failed.error);
    const soon = now.getTime() + 2 * 3_600_000;
    for (const r of rows) {
      const f = flags.get(r.id) ?? [];
      const start = new Date(r.scheduled_start).getTime();
      if (
        (r.status === "paid" || r.status === "assigned") &&
        start >= now.getTime() &&
        start <= soon
      )
        f.push("no_show_risk");
      if (incidents.data.some((i) => i.job_id === r.id)) f.push("open_incident");
      if (r.status === "quoted" && failed.data.some((p) => p.job_id === r.id))
        f.push("failed_payment");
    }
    return flags;
  }

  return {
    async list(query: ListOpsJobsQuery, now: Date): Promise<ListOpsJobsResponse> {
      const offset = query.cursor ? Number(query.cursor) || 0 : 0;
      let q = db.from("jobs").select(LIST_COLUMNS, { count: "exact" });

      if (query.q) {
        const code = query.q.match(/^(?:wk-?)?(\d{3,})$/i);
        if (code) {
          q = q.ilike("ref", `%${code[1]}%`);
        } else {
          const people = await profileIdsMatching(query.q);
          const [taskers, businesses] = await Promise.all([
            people.length
              ? db.from("taskers").select("id").in("user_id", people)
              : Promise.resolve({ data: [], error: null }),
            db
              .from("businesses")
              .select("id")
              .ilike("name", `%${query.q.replace(/[%,()]/g, "")}%`)
              .limit(50),
          ]);
          if (taskers.error) fail(taskers.error);
          if (businesses.error) fail(businesses.error);
          const ors = [
            people.length ? `customer_user_id.in.(${people.join(",")})` : null,
            taskers.data.length
              ? `assigned_tasker_id.in.(${taskers.data.map((t) => t.id).join(",")})`
              : null,
            businesses.data.length
              ? `business_id.in.(${businesses.data.map((b) => b.id).join(",")})`
              : null,
          ].filter(Boolean);
          if (ors.length === 0) return { items: [], total: 0, nextCursor: null };
          q = q.or(ors.join(","));
        }
      }
      if (query.status?.length) q = q.in("status", query.status);
      if (query.zone) {
        const z = await db.from("zones").select("id").eq("code", query.zone).maybeSingle();
        q = q.eq("zone_id", z.data?.id ?? "00000000-0000-0000-0000-000000000000");
      }
      if (query.category) {
        const c = await db
          .from("service_categories")
          .select("id")
          .eq("code", query.category)
          .maybeSingle();
        q = q.eq("category_id", c.data?.id ?? "00000000-0000-0000-0000-000000000000");
      }
      if (query.businessId) q = q.eq("business_id", query.businessId);
      if (query.taskerId) q = q.eq("assigned_tasker_id", query.taskerId);
      if (query.from) q = q.gte("scheduled_start", query.from);
      if (query.to) q = q.lt("scheduled_start", query.to);
      if (query.flag === "no_show_risk") {
        q = q
          .in("status", ["paid", "assigned"])
          .gte("scheduled_start", now.toISOString())
          .lte("scheduled_start", new Date(now.getTime() + 2 * 3_600_000).toISOString());
      } else if (query.flag === "open_incident") {
        const open = await db.from("incidents").select("job_id").neq("status", "resolved");
        if (open.error) fail(open.error);
        q = q.in("id", [...new Set(open.data.map((i) => i.job_id))]);
      } else if (query.flag === "failed_payment") {
        const failed = await db.from("payments").select("job_id").eq("status", "failed");
        if (failed.error) fail(failed.error);
        q = q
          .eq("status", "quoted")
          .in("id", [...new Set(failed.data.flatMap((p) => (p.job_id ? [p.job_id] : [])))]);
      } else if (query.flag === "price_adjusted") {
        return { items: [], total: 0, nextCursor: null };
      }
      q =
        query.sort === "created_desc"
          ? q.order("created_at", { ascending: false })
          : q.order("scheduled_start", { ascending: query.sort === "start_asc" });
      q = q.order("id").range(offset, offset + query.limit - 1);

      const { data, error, count } = await q;
      if (error) fail(error);
      const rows = data as unknown as ListRow[];
      const flags = await flagsFor(rows, now);
      const total = count ?? rows.length;
      return {
        items: rows.map((r) => ({
          id: r.id,
          ref: r.ref,
          status: r.status,
          scheduledStart: r.scheduled_start,
          category: r.service_categories ?? { code: "unknown", name: "Unknown" },
          zone: r.zones ?? { code: "unknown", name: "Unknown" },
          site: r.sites ?? { id: r.id, name: "Unknown site" },
          customer: {
            userId: r.customer_user_id,
            name: r.customer?.full_name ?? null,
            business: r.businesses,
          },
          tasker: r.taskers
            ? { id: r.taskers.id, name: r.taskers.profiles?.full_name ?? null }
            : null,
          total: r.price_pesewas === null ? null : ghs(r.price_pesewas),
          flags: flags.get(r.id) ?? [],
          simulated: r.is_demo,
          createdAt: r.created_at,
        })),
        total,
        nextCursor: offset + rows.length < total ? String(offset + rows.length) : null,
      };
    },

    /** Everything about one job except `can`, which depends on the caller's role. */
    async detail(
      jobId: string,
      role: StaffRole,
      now: Date,
    ): Promise<(Omit<OpsJobDetail, "can"> & { paidPesewas: number }) | null> {
      const job = await db
        .from("jobs")
        .select(
          "id, ref, status, source, is_demo, scheduled_start, scheduled_end, customer_notes, price_pesewas, commission_pesewas, tasker_payout_pesewas, customer_user_id, assigned_tasker_id, " +
            "zones(code, name), sites(id, name, address_text, landmark, latitude, longitude, access_notes), businesses(id, name), " +
            "customer:profiles!jobs_customer_user_id_fkey(full_name, phone), taskers(id, access_level, completed_jobs, profiles(full_name, phone))",
        )
        .eq("id", jobId)
        .maybeSingle();
      if (job.error) fail(job.error);
      if (!job.data) return null;
      const j = job.data as unknown as {
        id: string;
        ref: string;
        status: OpsJobDetail["header"]["status"];
        source: string;
        is_demo: boolean;
        scheduled_start: string;
        scheduled_end: string | null;
        customer_notes: string | null;
        price_pesewas: number | null;
        commission_pesewas: number | null;
        tasker_payout_pesewas: number | null;
        customer_user_id: string;
        assigned_tasker_id: string | null;
        zones: { code: string; name: string } | null;
        sites: {
          id: string;
          name: string;
          address_text: string | null;
          landmark: string | null;
          latitude: number | null;
          longitude: number | null;
          access_notes: string | null;
        } | null;
        businesses: { id: string; name: string } | null;
        customer: { full_name: string | null; phone: string | null } | null;
        taskers: {
          id: string;
          access_level: number;
          completed_jobs: number;
          profiles: { full_name: string | null; phone: string | null } | null;
        } | null;
      };

      const [
        lines,
        events,
        photos,
        checkins,
        payments,
        payouts,
        incidents,
        ratings,
        audit,
        taskerRatings,
        notes,
        refunds,
      ] = await Promise.all([
        db
          .from("job_line_items")
          .select("rate_item_id, description, unit, quantity, unit_price_pesewas, total_pesewas")
          .eq("job_id", jobId)
          .order("sort_order"),
        db
          .from("job_events")
          .select("id, from_status, to_status, actor_kind, actor_user_id, reason, created_at")
          .eq("job_id", jobId)
          .order("id"),
        db.from("job_photos").select("id, kind, url, taken_at, uploaded_by").eq("job_id", jobId),
        db
          .from("job_checkins")
          .select("id, kind, at, latitude, longitude, tasker_id")
          .eq("job_id", jobId),
        db
          .from("payments")
          .select(
            "id, status, amount_pesewas, method, failure_reason, created_at, paid_at, raw, payer_user_id",
          )
          .eq("job_id", jobId),
        db
          .from("payouts")
          .select("id, kind, status, amount_pesewas, created_at")
          .eq("job_id", jobId),
        db
          .from("incidents")
          .select("id, kind, status, description, outcome, created_at, reported_by, reporter_kind")
          .eq("job_id", jobId),
        db
          .from("ratings")
          .select("id, score, comment, created_at, rater_user_id")
          .eq("job_id", jobId),
        db
          .from("audit_log")
          .select("id, at, actor_user_id, action, changes, reason_code, reason_note, simulated")
          .eq("entity_type", "job")
          .eq("entity_id", jobId),
        j.assigned_tasker_id
          ? db
              .from("ratings")
              .select("score, jobs!inner(assigned_tasker_id)")
              .eq("jobs.assigned_tasker_id", j.assigned_tasker_id)
          : Promise.resolve({ data: [] as { score: number }[], error: null }),
        db.from("job_notes").select("id, body, author_user_id, created_at").eq("job_id", jobId),
        db.from("refunds").select("amount_pesewas, status").eq("job_id", jobId),
      ]);
      for (const r of [
        lines,
        events,
        photos,
        checkins,
        payments,
        payouts,
        incidents,
        ratings,
        audit,
        taskerRatings,
        notes,
        refunds,
      ])
        if (r.error) fail(r.error);

      const people = new Set<string>();
      for (const e of events.data ?? []) if (e.actor_user_id) people.add(e.actor_user_id);
      for (const a of audit.data ?? []) if (a.actor_user_id) people.add(a.actor_user_id);
      for (const n of notes.data ?? []) people.add(n.author_user_id);
      for (const p of photos.data ?? []) if (p.uploaded_by) people.add(p.uploaded_by);
      const names = new Map<string, string | null>();
      if (people.size) {
        const res = await db
          .from("profiles")
          .select("id, full_name")
          .in("id", [...people]);
        if (res.error) fail(res.error);
        for (const p of res.data) names.set(p.id, p.full_name);
      }
      const taskerName = j.taskers?.profiles?.full_name ?? null;
      const customerName = j.businesses?.name ?? j.customer?.full_name ?? null;
      const actor = (
        type: TimelineActor["type"],
        id: string | null,
        fallback?: string | null,
      ): TimelineActor => ({
        type,
        id,
        name: (id ? names.get(id) : undefined) ?? fallback ?? null,
      });
      const kindToType = (k: string): TimelineActor["type"] =>
        k === "customer" || k === "business_member"
          ? "customer"
          : k === "tasker" || k === "agency"
            ? "tasker"
            : k === "ops"
              ? "staff"
              : k === "agent"
                ? "agent"
                : "system";
      const sim = j.is_demo;

      const timeline: TimelineItem[] = [
        ...(events.data ?? []).map((e) => ({
          kind: "event" as const,
          id: `event-${e.id}`,
          at: e.created_at,
          actor: actor(
            kindToType(e.actor_kind),
            e.actor_user_id,
            e.actor_kind === "customer" || e.actor_kind === "business_member" ? customerName : null,
          ),
          simulated: sim,
          fromStatus: e.from_status,
          toStatus: e.to_status,
          reason: e.reason,
        })),
        ...(photos.data ?? []).flatMap((p) =>
          p.url
            ? [
                {
                  kind: "photo" as const,
                  id: `photo-${p.id}`,
                  at: p.taken_at,
                  actor: actor("tasker", p.uploaded_by, taskerName),
                  simulated: sim,
                  photoKind: p.kind,
                  url: p.url,
                  thumbUrl: p.url,
                  expiresAt: null,
                },
              ]
            : [],
        ),
        ...(checkins.data ?? []).map((c) => ({
          kind: "checkin" as const,
          id: `checkin-${c.id}`,
          at: c.at,
          actor: actor("tasker", null, taskerName),
          simulated: sim,
          checkinKind: c.kind as "arrival" | "departure",
          location:
            c.latitude !== null && c.longitude !== null
              ? { lat: Number(c.latitude), lng: Number(c.longitude) }
              : null,
        })),
        ...(payments.data ?? []).map((p) => ({
          kind: "payment" as const,
          id: `payment-${p.id}`,
          at: p.paid_at ?? p.created_at,
          actor: actor("customer", p.payer_user_id, customerName),
          simulated: sim || Boolean((p.raw as { demo?: boolean } | null)?.demo),
          status: p.status,
          amount: ghs(p.amount_pesewas),
          method: p.method,
          failureReason: p.failure_reason,
        })),
        ...(payouts.data ?? []).map((p) => ({
          kind: "payout" as const,
          id: `payout-${p.id}`,
          at: p.created_at,
          actor: actor("system", null, null),
          simulated: sim,
          payoutKind: p.kind,
          status: p.status,
          amount: ghs(p.amount_pesewas),
        })),
        ...(incidents.data ?? []).map((i) => ({
          kind: "incident" as const,
          id: `incident-${i.id}`,
          at: i.created_at,
          actor: actor(
            kindToType(i.reporter_kind),
            i.reported_by,
            i.reporter_kind === "ops" ? null : customerName,
          ),
          simulated: sim,
          incidentId: i.id,
          incidentKind: i.kind,
          status: i.status,
          description: i.description,
          outcome: i.outcome,
        })),
        ...(ratings.data ?? []).map((r) => ({
          kind: "rating" as const,
          id: `rating-${r.id}`,
          at: r.created_at,
          actor: actor("customer", r.rater_user_id, customerName),
          simulated: sim,
          score: r.score,
          comment: r.comment,
        })),
        ...(notes.data ?? []).map((n) => ({
          kind: "note" as const,
          id: `note-${n.id}`,
          at: n.created_at,
          actor: actor("staff", n.author_user_id, null),
          simulated: sim,
          body: n.body,
        })),
        // A note's audit row would repeat the note itself.
        ...(audit.data ?? [])
          .filter((a) => a.action !== "job.note")
          .map((a) => ({
            kind: "audit" as const,
            id: `audit-${a.id}`,
            at: a.at,
            actor: actor("staff", a.actor_user_id, null),
            simulated: a.simulated,
            action: a.action,
            changes:
              (a.changes as TimelineItem extends never
                ? never
                : { field: string; label: string; before: unknown; after: unknown }[]) ?? [],
            reason: a.reason_code ? { code: a.reason_code, note: a.reason_note } : null,
          })),
      ].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));

      // Refunded payments still count as paid; what went back is in `refunded`.
      const paidPesewas = (payments.data ?? [])
        .filter((p) => ["succeeded", "partially_refunded", "refunded"].includes(p.status))
        .reduce((s, p) => s + p.amount_pesewas, 0);
      const ratingsList = (taskerRatings.data ?? []) as { score: number }[];
      const arrival = (checkins.data ?? [])
        .filter((c) => c.kind === "arrival")
        .sort((a, b) => a.at.localeCompare(b.at))[0];
      const completed = (events.data ?? []).filter((e) => e.to_status === "completed").at(-1);
      const flags =
        (
          await flagsFor([{ id: j.id, status: j.status, scheduled_start: j.scheduled_start }], now)
        ).get(j.id) ?? [];

      return {
        header: {
          id: j.id,
          ref: j.ref,
          status: j.status,
          source: j.source,
          simulated: sim,
          customer: {
            userId: j.customer_user_id,
            name: j.customer?.full_name ?? null,
            phone: maskPhone(j.customer?.phone ?? null, role),
            business: j.businesses,
          },
          site: {
            id: j.sites?.id ?? j.id,
            name: j.sites?.name ?? "Unknown site",
            address: j.sites?.address_text ?? null,
            landmark: j.sites?.landmark ?? null,
            location:
              j.sites?.latitude != null && j.sites.longitude != null
                ? { lat: Number(j.sites.latitude), lng: Number(j.sites.longitude) }
                : null,
            accessNotes: j.sites?.access_notes ?? null,
            zone: j.zones ?? { code: "unknown", name: "Unknown" },
          },
          tasker: j.taskers
            ? {
                id: j.taskers.id,
                name: taskerName,
                phone: maskPhone(j.taskers.profiles?.phone ?? null, role),
                rating: ratingsList.length
                  ? Math.round(
                      (ratingsList.reduce((s, r) => s + r.score, 0) / ratingsList.length) * 10,
                    ) / 10
                  : null,
                completedJobs: j.taskers.completed_jobs,
                accessLevel: j.taskers.access_level,
              }
            : null,
          schedule: {
            start: j.scheduled_start,
            end: j.scheduled_end,
            leavingAt: null,
            checkInAt: arrival?.at ?? null,
            completedAt: completed?.created_at ?? null,
          },
          customerNotes: j.customer_notes,
          lines: (lines.data ?? []).map((l) => ({
            rateItemId: l.rate_item_id ?? "00000000-0000-0000-0000-000000000000",
            description: l.description,
            unit: l.unit,
            quantity: Number(l.quantity),
            unitPrice: ghs(l.unit_price_pesewas),
            total: ghs(l.total_pesewas),
          })),
          money: {
            price: j.price_pesewas === null ? null : ghs(j.price_pesewas),
            commission: j.commission_pesewas === null ? null : ghs(j.commission_pesewas),
            taskerPayout: j.tasker_payout_pesewas === null ? null : ghs(j.tasker_payout_pesewas),
            paid: ghs(paidPesewas),
            refunded: ghs(
              (refunds.data ?? [])
                .filter((r) => r.status !== "failed")
                .reduce((sum, r) => sum + r.amount_pesewas, 0),
            ),
          },
          incidentIds: (incidents.data ?? []).map((i) => i.id),
          conversationIds: [],
          flags,
        },
        timeline,
        paidPesewas,
      };
    },

    async candidates(jobId: string): Promise<OpsCandidate[] | null> {
      const job = await db
        .from("jobs")
        .select("id, scheduled_start, zone_id, category_id, assigned_tasker_id")
        .eq("id", jobId)
        .maybeSingle();
      if (job.error) fail(job.error);
      if (!job.data) return null;
      const start = new Date(job.data.scheduled_start);
      const windowFrom = new Date(start.getTime() - 3 * 3_600_000).toISOString();
      const windowTo = new Date(start.getTime() + 3 * 3_600_000).toISOString();
      const [taskers, busy, ratings] = await Promise.all([
        db
          .from("taskers")
          .select(
            "id, access_level, completed_jobs, profiles(full_name, photo_url), tasker_zones(zone_id), tasker_skills(category_id)",
          )
          .eq("status", "active"),
        db
          .from("jobs")
          .select("id, ref, scheduled_start, assigned_tasker_id")
          .not("assigned_tasker_id", "is", null)
          .in("status", ["assigned", "in_progress"])
          .gte("scheduled_start", windowFrom)
          .lte("scheduled_start", windowTo)
          .neq("id", jobId),
        db.from("ratings").select("score, jobs!inner(assigned_tasker_id)"),
      ]);
      for (const r of [taskers, busy, ratings]) if (r.error) fail(r.error);
      const ratingBy = new Map<string, number[]>();
      for (const r of (ratings.data ?? []) as unknown as {
        score: number;
        jobs: { assigned_tasker_id: string | null };
      }[]) {
        const t = r.jobs.assigned_tasker_id;
        if (t) ratingBy.set(t, [...(ratingBy.get(t) ?? []), r.score]);
      }
      const rows = (taskers.data ?? []) as unknown as {
        id: string;
        access_level: number;
        completed_jobs: number;
        profiles: { full_name: string | null; photo_url: string | null } | null;
        tasker_zones: { zone_id: string }[];
        tasker_skills: { category_id: string }[];
      }[];
      return rows
        .map((t) => {
          const zoneMatch = t.tasker_zones.some((z) => z.zone_id === job.data?.zone_id);
          const skillMatch = t.tasker_skills.some((s) => s.category_id === job.data?.category_id);
          const scores = ratingBy.get(t.id) ?? [];
          const rating = scores.length
            ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
            : null;
          const conflicts = (busy.data ?? [])
            .filter((b) => b.assigned_tasker_id === t.id)
            .map((b) => ({ jobId: b.id, ref: b.ref, start: b.scheduled_start }));
          const reasons: string[] = [];
          let score = 0;
          if (t.id === job.data?.assigned_tasker_id) reasons.push("Currently assigned");
          if (zoneMatch) {
            score += 40;
            reasons.push("Works in this zone");
          } else reasons.push("Outside their zones");
          if (skillMatch) {
            score += 30;
            reasons.push("Has the skill");
          } else reasons.push("Doesn't list this service");
          if (rating !== null) {
            score += rating * 4;
            reasons.push(`Rated ${rating.toFixed(1)}`);
          }
          score += Math.min(t.completed_jobs, 50) / 5;
          if (t.completed_jobs > 0) reasons.push(`${t.completed_jobs} jobs done`);
          if (conflicts.length) {
            score -= 50 * conflicts.length;
            reasons.push(`Busy within 3 hours (${conflicts.map((c) => c.ref).join(", ")})`);
          }
          return {
            taskerId: t.id,
            name: t.profiles?.full_name ?? null,
            photoUrl: t.profiles?.photo_url ?? null,
            zoneMatch,
            skillMatch,
            accessLevel: t.access_level,
            rating,
            completedJobs: t.completed_jobs,
            conflicts,
            score: Math.round(score * 10) / 10,
            reasons,
          };
        })
        .sort((a, b) => b.score - a.score);
    },

    async search(q: string, role: StaffRole): Promise<OpsSearchResponse> {
      const clean = q.replace(/[%,()]/g, "");
      const code = q.match(/^(?:wk-?)?(\d{3,})$/i);
      const findPeople = async () => {
        const ids = await profileIdsMatching(q);
        if (!ids.length)
          return [] as { id: string; full_name: string | null; phone: string | null }[];
        const res = await db
          .from("profiles")
          .select("id, full_name, phone")
          .in("id", ids.slice(0, 8));
        if (res.error) fail(res.error);
        return res.data;
      };
      const findJobs = async () => {
        if (!code)
          return [] as {
            id: string;
            ref: string;
            status: OpsSearchResponse["jobs"][number]["status"];
            scheduled_start: string;
            sites: { name: string } | null;
          }[];
        const res = await db
          .from("jobs")
          .select("id, ref, status, scheduled_start, sites(name)")
          .ilike("ref", `%${code[1]}%`)
          .limit(5);
        if (res.error) fail(res.error);
        return res.data as unknown as {
          id: string;
          ref: string;
          status: OpsSearchResponse["jobs"][number]["status"];
          scheduled_start: string;
          sites: { name: string } | null;
        }[];
      };
      const [jobRows, peopleRows, businesses] = await Promise.all([
        findJobs(),
        findPeople(),
        db.from("businesses").select("id, name").ilike("name", `%${clean}%`).limit(5),
      ]);
      if (businesses.error) fail(businesses.error);
      const people = { data: peopleRows };
      const jobs = { data: jobRows };
      const ids = (people.data ?? []).map((p) => p.id);
      const [taskers, staff] = ids.length
        ? await Promise.all([
            db.from("taskers").select("user_id").in("user_id", ids),
            db.from("staff_members").select("user_id").in("user_id", ids),
          ])
        : [{ data: [] as { user_id: string }[] }, { data: [] as { user_id: string }[] }];
      const taskerSet = new Set((taskers.data ?? []).map((t) => t.user_id));
      const staffSet = new Set((staff.data ?? []).map((s) => s.user_id));
      return {
        jobs: (
          (jobs.data ?? []) as unknown as {
            id: string;
            ref: string;
            status: OpsSearchResponse["jobs"][number]["status"];
            scheduled_start: string;
            sites: { name: string } | null;
          }[]
        ).map((j) => ({
          id: j.id,
          ref: j.ref,
          status: j.status,
          scheduledStart: j.scheduled_start,
          siteName: j.sites?.name ?? "",
        })),
        people: (people.data ?? []).map((p) => {
          const roles: ("customer" | "tasker" | "staff")[] = [];
          if (taskerSet.has(p.id)) roles.push("tasker");
          if (staffSet.has(p.id)) roles.push("staff");
          if (roles.length === 0) roles.push("customer");
          return { userId: p.id, name: p.full_name, phone: maskPhone(p.phone, role), roles };
        }),
        businesses: businesses.data ?? [],
      };
    },
  };
}

export type OpsJobsReader = ReturnType<typeof createOpsJobsReader>;
