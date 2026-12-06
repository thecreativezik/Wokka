import { createServiceClient, type DbConfig } from "@wokka/db";
import { HttpError } from "../errors";
import type { LifecycleStore } from "./types";

/** check_violation from app.lock_job and friends: the job isn't in the right state. */
function fail(error: { code?: string; message: string }): never {
  if (error.code === "23514") throw new HttpError(422, "wrong_status", error.message);
  throw new Error(`database: ${error.message}`);
}

export function createSupabaseLifecycleStore(config: DbConfig): LifecycleStore {
  const db = createServiceClient(config);

  return {
    async get(jobId) {
      const { data, error } = await db
        .from("jobs")
        .select("id, status, price_pesewas, assigned_tasker_id, business_id, customer_user_id")
        .eq("id", jobId)
        .maybeSingle();
      if (error) fail(error);
      return data
        ? {
            id: data.id,
            status: data.status,
            pricePesewas: data.price_pesewas,
            assignedTaskerId: data.assigned_tasker_id,
            businessId: data.business_id,
            customerUserId: data.customer_user_id,
          }
        : null;
    },

    async commissionRule(kind) {
      const { data, error } = await db
        .from("commission_rules")
        .select("id, rate_bps")
        .eq("kind", kind)
        .is("valid_to", null)
        .single();
      if (error) fail(error);
      return { id: data.id, rateBps: data.rate_bps };
    },

    async taskerAgency(taskerId) {
      const { data, error } = await db
        .from("taskers")
        .select("agency_id")
        .eq("id", taskerId)
        .single();
      if (error) fail(error);
      return data.agency_id;
    },

    async assign(jobId, taskerId, split, actor, reason) {
      const { error } = await db.rpc("assign_job", {
        p_job_id: jobId,
        p_tasker_id: taskerId,
        p_commission_rule_id: split.commissionRuleId,
        p_commission_pesewas: split.commissionPesewas,
        p_payout_pesewas: split.payoutPesewas,
        p_actor_kind: actor.kind,
        p_actor_user_id: actor.userId as string,
        p_reason: reason,
      });
      if (error) fail(error);
    },

    async replaceNoShow(jobId, standbyTaskerId, split, actor) {
      const { error } = await db.rpc("replace_no_show", {
        p_job_id: jobId,
        p_standby_tasker_id: standbyTaskerId,
        p_commission_rule_id: split.commissionRuleId,
        p_commission_pesewas: split.commissionPesewas,
        p_payout_pesewas: split.payoutPesewas,
        p_actor_kind: actor.kind,
        p_actor_user_id: actor.userId as string,
      });
      if (error) fail(error);
    },

    async checkIn(jobId, at, beforePhotoUrls) {
      // Generated RPC types mark every argument non-null; location and selfie may be null.
      const { error } = await db.rpc("check_in_job", {
        p_job_id: jobId,
        p_at: at.toISOString(),
        p_latitude: null as unknown as number,
        p_longitude: null as unknown as number,
        p_selfie_path: null as unknown as string,
        p_before_photo_urls: beforePhotoUrls,
      });
      if (error) fail(error);
    },

    async complete(jobId, at, afterPhotoUrls) {
      const { error } = await db.rpc("complete_job", {
        p_job_id: jobId,
        p_at: at.toISOString(),
        p_after_photo_urls: afterPhotoUrls,
      });
      if (error) fail(error);
    },

    async confirm(jobId, actor, rating, reason) {
      const { error } = await db.rpc("confirm_job", {
        p_job_id: jobId,
        p_actor_kind: actor.kind,
        p_actor_user_id: actor.userId as string,
        // Explicit nulls: supabase-js drops undefined arguments and the function lookup fails.
        p_score: (rating?.score ?? null) as number,
        p_comment: (rating?.comment ?? null) as string,
        p_reason: reason,
      });
      if (error) fail(error);
    },

    async reportIssue(jobId, kind, description, actor) {
      const { error } = await db.rpc("report_job_issue", {
        p_job_id: jobId,
        p_kind: kind,
        p_description: description,
        p_actor_kind: actor.kind,
        p_actor_user_id: actor.userId as string,
      });
      if (error) fail(error);
    },
  };
}
