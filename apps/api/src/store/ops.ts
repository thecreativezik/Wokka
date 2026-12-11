import type {
  AuditEntry,
  ListAuditResponse,
  OpsCounts,
  Setting,
  StaffRole,
} from "@wokka/contracts";
import { createServiceClient, type DbConfig } from "@wokka/db";
import { HttpError } from "../errors";
import type { OpsStore } from "./types";

function fail(error: { code?: string; message: string }): never {
  if (error.code === "40001") throw new HttpError(409, "version_conflict", error.message);
  if (error.code === "P0002") throw new HttpError(404, "not_found", error.message);
  throw new Error(`database: ${error.message}`);
}

const SETTINGS_TTL_MS = 15_000;

export function createSupabaseOpsStore(config: DbConfig): OpsStore {
  const db = createServiceClient(config);
  let cache: { at: number; values: Record<string, unknown> } | null = null;

  type SettingRow = {
    key: string;
    kind: string;
    label: string;
    description: string | null;
    unit: string | null;
    value: unknown;
    version: number;
    placeholder: boolean;
    updated_at: string;
    updated_by: string | null;
  };
  const SETTING_COLUMNS =
    "key, kind, label, description, unit, value, version, placeholder, updated_at, updated_by";

  type Ref = { id: string; name: string | null; role: StaffRole | null };
  async function staffRefs(ids: (string | null)[]): Promise<Map<string, Ref>> {
    const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    if (unique.length === 0) return new Map();
    const [profiles, staff] = await Promise.all([
      db.from("profiles").select("id, full_name").in("id", unique),
      db.from("staff_members").select("user_id, role").in("user_id", unique),
    ]);
    if (profiles.error) fail(profiles.error);
    if (staff.error) fail(staff.error);
    const roles = new Map(staff.data.map((s) => [s.user_id, s.role]));
    return new Map(
      profiles.data.map((p) => [
        p.id,
        { id: p.id, name: p.full_name, role: roles.get(p.id) ?? null },
      ]),
    );
  }

  function toSetting(row: SettingRow, refs: Map<string, Ref>): Setting {
    return {
      key: row.key,
      kind: row.kind as Setting["kind"],
      label: row.label,
      description: row.description,
      unit: row.unit,
      value: row.value,
      version: row.version,
      placeholder: row.placeholder,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by
        ? (refs.get(row.updated_by) ?? { id: row.updated_by, name: null, role: null })
        : null,
    };
  }

  return {
    async listStaff() {
      const { data, error } = await db
        .from("staff_members")
        .select(
          "user_id, role, status, last_seen_at, created_at, profiles!staff_members_user_id_fkey(full_name, phone)",
        )
        .order("created_at");
      if (error) fail(error);
      return data.map((row) => {
        const profile = row.profiles as { full_name: string | null; phone: string | null } | null;
        return {
          userId: row.user_id,
          name: profile?.full_name ?? null,
          phone: profile?.phone ?? null,
          role: row.role,
          status: row.status,
          lastSeenAt: row.last_seen_at,
          joinedAt: row.created_at,
        };
      });
    },

    async getStaff(userId) {
      const { data, error } = await db
        .from("staff_members")
        .select("user_id, role, status, profiles!staff_members_user_id_fkey(full_name, phone)")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) fail(error);
      if (!data) return null;
      const profile = data.profiles as { full_name: string | null; phone: string | null } | null;
      return {
        userId: data.user_id,
        role: data.role,
        status: data.status,
        name: profile?.full_name ?? null,
        phone: profile?.phone ?? null,
      };
    },

    async setStaff(userId, role, status, by, reason) {
      const { error } = await db.rpc("ops_set_staff", {
        p_user_id: userId,
        p_role: role,
        p_status: status,
        p_by: by,
        p_reason_code: reason,
        p_reason_note: null as unknown as string,
      });
      if (error) fail(error);
    },

    async isSessionVerified(sessionId, userId, now) {
      const { data, error } = await db
        .from("staff_sessions")
        .select("session_id")
        .eq("session_id", sessionId)
        .eq("user_id", userId)
        .gt("expires_at", now.toISOString())
        .maybeSingle();
      if (error) fail(error);
      return data !== null;
    },

    async recordVerifiedSession(sessionId, userId, method, expiresAt) {
      const { error } = await db.from("staff_sessions").upsert({
        session_id: sessionId,
        user_id: userId,
        method,
        expires_at: expiresAt.toISOString(),
      });
      if (error) fail(error);
    },

    async touch(userId, at) {
      await db
        .from("staff_members")
        .update({ last_seen_at: at.toISOString() })
        .eq("user_id", userId);
    },

    async listSettings() {
      const { data, error } = await db.from("settings").select(SETTING_COLUMNS).order("key");
      if (error) fail(error);
      const rows = data as SettingRow[];
      const refs = await staffRefs(rows.map((r) => r.updated_by));
      return rows.map((r) => toSetting(r, refs));
    },

    async updateSetting(key, value, expectedVersion, staffUserId, reason) {
      const { data, error } = await db.rpc("ops_update_setting", {
        p_key: key,
        p_value: value as never,
        p_expected_version: expectedVersion,
        p_staff_user_id: staffUserId,
        p_reason_code: reason.code,
        p_reason_note: (reason.note ?? null) as string,
      });
      if (error) fail(error);
      cache = null;
      const row = data as unknown as SettingRow;
      const version = await db
        .from("settings_versions")
        .select("audit_id")
        .eq("key", key)
        .eq("version", row.version)
        .single();
      if (version.error) fail(version.error);
      const refs = await staffRefs([row.updated_by]);
      return { item: toSetting(row, refs), auditId: Number(version.data.audit_id) };
    },

    async listAudit(query): Promise<ListAuditResponse> {
      let q = db
        .from("audit_log")
        .select(
          "id, at, actor_user_id, actor_role, action, entity_type, entity_id, changes, reason_code, reason_note, simulated",
          {
            count: "exact",
          },
        )
        .order("id", { ascending: false })
        .limit(query.limit + 1);
      if (query.entityType) q = q.eq("entity_type", query.entityType);
      if (query.entityId) q = q.eq("entity_id", query.entityId);
      if (query.actorId) q = q.eq("actor_user_id", query.actorId);
      if (query.action) q = q.eq("action", query.action);
      if (query.cursor) q = q.lt("id", Number(query.cursor));
      const { data, error, count } = await q;
      if (error) fail(error);
      const page = data.slice(0, query.limit);
      const refs = await staffRefs(page.map((r) => r.actor_user_id));
      const items: AuditEntry[] = page.map((r) => ({
        id: Number(r.id),
        at: r.at,
        actor: r.actor_user_id
          ? {
              id: r.actor_user_id,
              name: refs.get(r.actor_user_id)?.name ?? null,
              role: r.actor_role,
            }
          : null,
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        changes: (r.changes as AuditEntry["changes"]) ?? [],
        reason: r.reason_code ? { code: r.reason_code, note: r.reason_note } : null,
        simulated: r.simulated,
      }));
      const last = page.at(-1);
      // The total counts entries matching the filters (cursor aside).
      return {
        items,
        total: count ?? items.length,
        nextCursor: data.length > query.limit && last ? String(last.id) : null,
      };
    },

    async counts(now): Promise<OpsCounts> {
      const soon = new Date(now.getTime() + 2 * 3_600_000).toISOString();
      const dayAgo = new Date(now.getTime() - 24 * 3_600_000).toISOString();
      const head = { count: "exact" as const, head: true };
      const [incidents, damage, payouts, applicants, risk] = await Promise.all([
        db.from("incidents").select("id", head).neq("status", "resolved"),
        db
          .from("incidents")
          .select("id", head)
          .eq("kind", "damage")
          .neq("status", "resolved")
          .lt("created_at", dayAgo),
        db.from("payouts").select("id", head).eq("status", "failed"),
        db.from("taskers").select("id", head).in("status", ["applicant", "vetting"]),
        // Jobs starting within 2 hours that are still waiting for a tasker or a check-in.
        db
          .from("jobs")
          .select("id", head)
          .in("status", ["paid", "assigned"])
          .gte("scheduled_start", now.toISOString())
          .lte("scheduled_start", soon),
      ]);
      for (const r of [incidents, damage, payouts, applicants, risk]) if (r.error) fail(r.error);
      return {
        handoversWaiting: null,
        openIncidents: incidents.count ?? 0,
        damageNearDeadline: damage.count ?? 0,
        failedPayouts: payouts.count ?? 0,
        pendingApplicants: applicants.count ?? 0,
        transcriptsToReview: null,
        noShowRisk: risk.count ?? 0,
      };
    },

    async settingValues() {
      if (cache && Date.now() - cache.at < SETTINGS_TTL_MS) return cache.values;
      const { data, error } = await db.from("settings").select("key, value");
      if (error) fail(error);
      cache = { at: Date.now(), values: Object.fromEntries(data.map((r) => [r.key, r.value])) };
      return cache.values;
    },
  };
}
