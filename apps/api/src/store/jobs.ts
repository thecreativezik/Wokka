import type { JobDetail, JobSummary, ListJobsResponse } from "@wokka/contracts";
import { AUTO_CONFIRM_HOURS } from "@wokka/core";
import { createServiceClient, createUserClient, type DbConfig } from "@wokka/db";
import type { AuthUser, JobsStore } from "./types";

const ghs = (amount: number) => ({ amount, currency: "GHS" as const });

const JOB_COLUMNS =
  "id, ref, status, source, scheduled_start, scheduled_end, price_pesewas, assigned_tasker_id, business_id, customer_notes, quote_expires_at, service_categories(code, name), sites(id, name)";

function fail(error: { message: string }): never {
  throw new Error(`database: ${error.message}`);
}

/** Cursor = base64url("<scheduled_start>|<id>") of the last row on the page. */
const encodeCursor = (start: string, id: string) =>
  Buffer.from(`${start}|${id}`).toString("base64url");
function decodeCursor(cursor: string): { start: string; id: string } | null {
  const [start, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  return start && id ? { start, id } : null;
}

export function createSupabaseJobsStore(
  config: DbConfig,
  options: { autoConfirmHours?: () => Promise<number> } = {},
): JobsStore {
  const autoConfirmHours = options.autoConfirmHours ?? (async () => AUTO_CONFIRM_HOURS);
  const service = createServiceClient(config);
  const db = (user: AuthUser) => createUserClient(config, user.accessToken);

  /**
   * Name and photo of the assigned taskers. Only called with tasker ids taken from job rows the
   * user could already read under RLS, so it reveals nothing they can't see.
   */
  async function taskerCards(taskerIds: string[]) {
    const ids = [...new Set(taskerIds)];
    if (ids.length === 0) return new Map<string, { name: string; photoUrl: string | null }>();
    const { data, error } = await service
      .from("taskers")
      .select("id, profiles(full_name, photo_url)")
      .in("id", ids);
    if (error) fail(error);
    return new Map(
      data.map((t) => [
        t.id,
        { name: t.profiles?.full_name ?? "Your tasker", photoUrl: t.profiles?.photo_url ?? null },
      ]),
    );
  }

  type Row = {
    id: string;
    ref: string;
    status: JobSummary["status"];
    source: JobSummary["source"];
    scheduled_start: string;
    scheduled_end: string | null;
    price_pesewas: number | null;
    assigned_tasker_id: string | null;
    business_id: string | null;
    customer_notes: string | null;
    quote_expires_at: string | null;
    service_categories: { code: string; name: string } | null;
    sites: { id: string; name: string } | null;
  };

  function toSummary(row: Row, cards: Awaited<ReturnType<typeof taskerCards>>): JobSummary {
    if (!row.service_categories || !row.sites)
      throw new Error(`job ${row.id} is missing its category or site`);
    return {
      id: row.id,
      ref: row.ref,
      status: row.status,
      source: row.source,
      category: row.service_categories,
      site: row.sites,
      scheduledStart: row.scheduled_start,
      scheduledEnd: row.scheduled_end,
      total: row.price_pesewas === null ? null : ghs(row.price_pesewas),
      tasker: row.assigned_tasker_id ? (cards.get(row.assigned_tasker_id) ?? null) : null,
    };
  }

  return {
    async create(job) {
      // Generated RPC types mark every argument non-null; business and notes may be null here.
      const { data, error } = await service.rpc("create_job", {
        p_customer_user_id: job.customerUserId,
        p_business_id: job.businessId as string,
        p_site_id: job.siteId,
        p_category_id: job.priced.categoryId,
        p_zone_id: job.priced.zoneId,
        p_scheduled_start: job.scheduledStart,
        p_rate_card_id: job.priced.rateCardId,
        p_price_pesewas: job.priced.totalPesewas,
        p_quote_expires_at: job.quoteExpiresAt,
        p_customer_notes: job.customerNotes as string,
        p_source: "web",
        p_actor_kind: job.actorKind,
        p_lines: job.priced.lines.map((l) => ({
          rate_item_id: l.rateItemId,
          description: l.description,
          unit: l.unit,
          quantity: l.quantity,
          unit_price_pesewas: l.unitPricePesewas,
          total_pesewas: l.totalPesewas,
        })),
      });
      if (error) fail(error);
      return data;
    },

    async list(user, query): Promise<ListJobsResponse> {
      const ascending = query.order === "asc";
      let q = db(user)
        .from("jobs")
        .select(JOB_COLUMNS)
        .order("scheduled_start", { ascending })
        .order("id", { ascending })
        .limit(query.limit + 1);
      if (query.businessId) q = q.eq("business_id", query.businessId);
      if (query.status?.length) q = q.in("status", query.status);
      if (query.from) q = q.gte("scheduled_start", query.from);
      if (query.to) q = q.lt("scheduled_start", query.to);
      const cursor = query.cursor ? decodeCursor(query.cursor) : null;
      if (cursor) {
        const op = ascending ? "gt" : "lt";
        q = q.or(
          `scheduled_start.${op}."${cursor.start}",and(scheduled_start.eq."${cursor.start}",id.${op}.${cursor.id})`,
        );
      }
      const { data, error } = await q;
      if (error) fail(error);
      const rows = data as Row[];
      const page = rows.slice(0, query.limit);
      const cards = await taskerCards(
        page.flatMap((r) => (r.assigned_tasker_id ? [r.assigned_tasker_id] : [])),
      );
      const last = page.at(-1);
      return {
        items: page.map((r) => toSummary(r, cards)),
        nextCursor:
          rows.length > query.limit && last ? encodeCursor(last.scheduled_start, last.id) : null,
      };
    },

    async get(user, jobId): Promise<JobDetail | null> {
      const client = db(user);
      const job = await client.from("jobs").select(JOB_COLUMNS).eq("id", jobId).maybeSingle();
      if (job.error) fail(job.error);
      if (!job.data) return null;
      const row = job.data as Row;
      const [lines, events, cards, arrival, photos, rating, incidents] = await Promise.all([
        client
          .from("job_line_items")
          .select("rate_item_id, description, unit, quantity, unit_price_pesewas, total_pesewas")
          .eq("job_id", jobId)
          .order("sort_order"),
        client
          .from("job_events")
          .select("from_status, to_status, actor_kind, reason, created_at")
          .eq("job_id", jobId)
          .order("id"),
        taskerCards(row.assigned_tasker_id ? [row.assigned_tasker_id] : []),
        client
          .from("job_checkins")
          .select("at")
          .eq("job_id", jobId)
          .eq("kind", "arrival")
          .order("at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        client
          .from("job_photos")
          .select("id, kind, url, taken_at")
          .eq("job_id", jobId)
          .order("taken_at"),
        client
          .from("ratings")
          .select("score, comment, created_at")
          .eq("job_id", jobId)
          .eq("direction", "customer_to_tasker")
          .maybeSingle(),
        client
          .from("incidents")
          .select("id, kind, status, description, outcome, created_at, resolved_at")
          .eq("job_id", jobId)
          .order("created_at"),
      ]);
      for (const r of [lines, events, arrival, photos, rating, incidents])
        if (r.error) fail(r.error);
      if (lines.error || events.error || photos.error || incidents.error)
        throw new Error("unreachable");
      const completedAt =
        row.status === "completed"
          ? events.data.findLast((e) => e.to_status === "completed")?.created_at
          : undefined;
      return {
        ...toSummary(row, cards),
        arrivedAt: arrival.data?.at ?? null,
        // Uploaded photos (storage_path, signed URLs) arrive with the WhatsApp tasker flow.
        photos: photos.data.flatMap((p) =>
          p.url ? [{ id: p.id, kind: p.kind, url: p.url, takenAt: p.taken_at }] : [],
        ),
        rating: rating.data
          ? { score: rating.data.score, comment: rating.data.comment, at: rating.data.created_at }
          : null,
        incidents: incidents.data.map((i) => ({
          id: i.id,
          kind: i.kind,
          status: i.status,
          description: i.description,
          outcome: i.outcome,
          createdAt: i.created_at,
          resolvedAt: i.resolved_at,
        })),
        autoConfirmAt: completedAt
          ? new Date(
              new Date(completedAt).getTime() + (await autoConfirmHours()) * 3_600_000,
            ).toISOString()
          : null,
        businessId: row.business_id,
        customerNotes: row.customer_notes,
        quoteExpiresAt: row.quote_expires_at,
        lines: lines.data.map((l) => ({
          rateItemId: l.rate_item_id ?? "",
          description: l.description,
          unit: l.unit,
          quantity: Number(l.quantity),
          unitPrice: ghs(l.unit_price_pesewas),
          total: ghs(l.total_pesewas),
        })),
        events: events.data.map((e) => ({
          fromStatus: e.from_status,
          toStatus: e.to_status,
          actorKind: e.actor_kind,
          reason: e.reason,
          at: e.created_at,
        })),
      };
    },

    async getRef(user, jobId) {
      const { data, error } = await db(user)
        .from("jobs")
        .select("id, status, customer_user_id, business_id")
        .eq("id", jobId)
        .maybeSingle();
      if (error) fail(error);
      return data
        ? {
            id: data.id,
            status: data.status,
            customerUserId: data.customer_user_id,
            businessId: data.business_id,
          }
        : null;
    },

    async isBusinessMember(user, businessId) {
      const { data, error } = await db(user)
        .from("business_members")
        .select("user_id")
        .eq("business_id", businessId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) fail(error);
      return data !== null;
    },

    async cancel(jobId, by, reason) {
      const update = await service.from("jobs").update({ cancel_reason: reason }).eq("id", jobId);
      if (update.error) fail(update.error);
      const { error } = await service.rpc("transition_job", {
        p_job_id: jobId,
        p_to_status: "cancelled",
        p_actor_kind: by.actorKind,
        p_actor_user_id: by.userId,
        p_reason: reason,
      });
      if (error) fail(error);
    },
  };
}
