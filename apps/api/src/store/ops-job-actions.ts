import { createServiceClient, type DbConfig } from "@wokka/db";
import { HttpError } from "../errors";

export type Split = { commissionRuleId: string; commissionPesewas: number; payoutPesewas: number };
type Reason = { code: string; note?: string | null };

/** Database errors from the console's job functions, as API errors the screens can show. */
function fail(error: { code?: string; message: string }): never {
  if (error.code === "23514") throw new HttpError(409, "not_allowed", tidy(error.message));
  if (error.code === "42501")
    throw new HttpError(403, "not_staff", "This console is for Wokka staff.");
  if (error.code === "P0002") throw new HttpError(404, "not_found", "Job not found.");
  throw new Error(`database: ${error.message}`);
}
/** "job WK-1 is completed, expected {paid}" -> a sentence without the internals. */
function tidy(message: string) {
  const m = message.match(/^job (\S+) is (\w+), expected/);
  if (m?.[1] && m[2])
    return `${m[1]} is ${m[2].replace("_", " ")} now, so this can't be done. Refresh to see the latest.`;
  return `${message.charAt(0).toUpperCase()}${message.slice(1).replace(/\s+\d+$/, "")}.`;
}

/**
 * The console's job actions. Each is one database function that writes the change, the audit
 * row and any ledger lines together, and returns the audit id.
 */
export function createOpsJobActions(config: DbConfig) {
  const db = createServiceClient(config);
  const audited = async (
    p: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>,
  ) => {
    const { data, error } = await p;
    if (error) fail(error);
    return Number(data);
  };

  return {
    /** What a refund would look like now: inputs for the dry run. */
    async refundBasis(jobId: string) {
      const [job, pays, refs] = await Promise.all([
        db
          .from("jobs")
          .select("status, price_pesewas, tasker_payout_pesewas, is_demo")
          .eq("id", jobId)
          .maybeSingle(),
        db.from("payments").select("amount_pesewas, status").eq("job_id", jobId),
        db.from("refunds").select("amount_pesewas, status").eq("job_id", jobId),
      ]);
      for (const r of [job, pays, refs]) if (r.error) fail(r.error);
      if (!job.data) return null;
      const paid = (pays.data ?? [])
        .filter((p) => ["succeeded", "partially_refunded", "refunded"].includes(p.status))
        .reduce((s, p) => s + p.amount_pesewas, 0);
      const refunded = (refs.data ?? [])
        .filter((r) => r.status !== "failed")
        .reduce((s, r) => s + r.amount_pesewas, 0);
      return {
        status: job.data.status,
        pricePesewas: job.data.price_pesewas ?? 0,
        taskerPayoutPesewas: job.data.tasker_payout_pesewas ?? 0,
        simulated: job.data.is_demo,
        paid,
        refunded,
      };
    },
    assign: (jobId: string, taskerId: string, split: Split, staff: string, reason: Reason) =>
      audited(
        db.rpc("ops_assign_job", {
          p_job_id: jobId,
          p_tasker_id: taskerId,
          p_commission_rule_id: split.commissionRuleId,
          p_commission_pesewas: split.commissionPesewas,
          p_payout_pesewas: split.payoutPesewas,
          p_staff: staff,
          p_reason_code: reason.code,
          p_reason_note: (reason.note ?? null) as string,
        }),
      ),
    standby: (jobId: string, taskerId: string, split: Split, staff: string, reason: Reason) =>
      audited(
        db.rpc("ops_standby_job", {
          p_job_id: jobId,
          p_standby_tasker_id: taskerId,
          p_commission_rule_id: split.commissionRuleId,
          p_commission_pesewas: split.commissionPesewas,
          p_payout_pesewas: split.payoutPesewas,
          p_staff: staff,
          p_reason_code: reason.code,
          p_reason_note: (reason.note ?? null) as string,
        }),
      ),
    cancel: (
      jobId: string,
      staff: string,
      reason: Reason,
      idempotencyKey: string,
      simulated: boolean,
    ) =>
      audited(
        db.rpc("ops_cancel_job", {
          p_job_id: jobId,
          p_reason_code: reason.code,
          p_reason_note: (reason.note ?? null) as string,
          p_staff: staff,
          p_idempotency_key: idempotencyKey,
          p_simulated: simulated,
        }),
      ),
    refund: (
      jobId: string,
      amount: number,
      staff: string,
      reason: Reason,
      idempotencyKey: string,
      simulated: boolean,
    ) =>
      audited(
        db.rpc("ops_refund_job", {
          p_job_id: jobId,
          p_amount_pesewas: amount,
          p_reason_code: reason.code,
          p_reason_note: (reason.note ?? null) as string,
          p_staff: staff,
          p_idempotency_key: idempotencyKey,
          p_simulated: simulated,
        }),
      ),
    adjustPrice: (jobId: string, price: number, staff: string, reason: Reason) =>
      audited(
        db.rpc("ops_adjust_price", {
          p_job_id: jobId,
          p_price_pesewas: price,
          p_staff: staff,
          p_reason_code: reason.code,
          p_reason_note: (reason.note ?? null) as string,
        }),
      ),
    note: (jobId: string, body: string, staff: string) =>
      audited(
        db.rpc("ops_add_job_note", { p_job_id: jobId, p_body: body, p_staff: staff } as never),
      ),
  };
}

export type OpsJobActions = ReturnType<typeof createOpsJobActions>;
