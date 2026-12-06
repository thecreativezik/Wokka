import {
  createServiceClient,
  createUserClient,
  type DbConfig,
  type Json,
  type Tables,
} from "@wokka/db";
import type { AuthUser, PaymentRecord, PaymentsStore } from "./types";

const COLUMNS =
  "id, job_id, status, amount_pesewas, next_action, display_text, failure_reason, paid_at, created_at, provider_reference";

type Row = Pick<
  Tables<"payments">,
  | "id"
  | "job_id"
  | "status"
  | "amount_pesewas"
  | "next_action"
  | "display_text"
  | "failure_reason"
  | "paid_at"
  | "created_at"
  | "provider_reference"
>;

function toRecord(row: Row): PaymentRecord {
  return {
    id: row.id,
    jobId: row.job_id,
    status: row.status,
    amount: { amount: row.amount_pesewas, currency: "GHS" },
    nextAction: row.next_action as PaymentRecord["nextAction"],
    displayText: row.display_text,
    failureReason: row.failure_reason,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    reference: row.provider_reference,
  };
}

function fail(error: { message: string }): never {
  throw new Error(`database: ${error.message}`);
}

export function createSupabasePaymentsStore(config: DbConfig): PaymentsStore {
  const service = createServiceClient(config);

  return {
    async getJobForPayment(user: AuthUser, jobId) {
      const { data, error } = await createUserClient(config, user.accessToken)
        .from("jobs")
        .select(
          "id, ref, status, price_pesewas, quote_expires_at, site_id, business_id, customer_user_id, scheduled_start, service_categories(code), job_line_items(rate_item_id, quantity, sort_order)",
        )
        .eq("id", jobId)
        .maybeSingle();
      if (error) fail(error);
      if (!data) return null;
      return {
        id: data.id,
        ref: data.ref,
        status: data.status,
        pricePesewas: data.price_pesewas,
        quoteExpiresAt: data.quote_expires_at,
        siteId: data.site_id,
        businessId: data.business_id,
        customerUserId: data.customer_user_id,
        categoryCode: data.service_categories?.code ?? "",
        scheduledStart: data.scheduled_start,
        lines: [...data.job_line_items]
          .sort((a, b) => a.sort_order - b.sort_order)
          .flatMap((l) =>
            l.rate_item_id ? [{ rateItemId: l.rate_item_id, quantity: Number(l.quantity) }] : [],
          ),
      };
    },

    async extendQuote(jobId, expiresAt) {
      const { error } = await service
        .from("jobs")
        .update({ quote_expires_at: expiresAt })
        .eq("id", jobId);
      if (error) fail(error);
    },

    async findRecentPending(jobId, since) {
      const { data, error } = await service
        .from("payments")
        .select(COLUMNS)
        .eq("job_id", jobId)
        .eq("status", "pending")
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) fail(error);
      return data ? toRecord(data) : null;
    },

    async create(p) {
      const { data, error } = await service
        .from("payments")
        .insert({
          job_id: p.jobId,
          business_id: p.businessId,
          payer_user_id: p.payerUserId,
          provider: "paystack",
          provider_reference: p.reference,
          method: "mobile_money",
          amount_pesewas: p.amountPesewas,
        })
        .select(COLUMNS)
        .single();
      if (error) fail(error);
      return toRecord(data);
    },

    async setNextStep(reference, step) {
      const { data, error } = await service
        .from("payments")
        .update({ next_action: step.nextAction, display_text: step.displayText })
        .eq("provider_reference", reference)
        .eq("status", "pending")
        .select(COLUMNS)
        .maybeSingle();
      if (error) fail(error);
      if (data) return toRecord(data);
      const current = await this.getByReference(reference);
      if (!current) throw new Error(`payment ${reference} vanished`);
      return current;
    },

    async get(user, paymentId) {
      const { data, error } = await createUserClient(config, user.accessToken)
        .from("payments")
        .select(COLUMNS)
        .eq("id", paymentId)
        .maybeSingle();
      if (error) fail(error);
      return data ? toRecord(data) : null;
    },

    async getByReference(reference) {
      const { data, error } = await service
        .from("payments")
        .select(COLUMNS)
        .eq("provider_reference", reference)
        .maybeSingle();
      if (error) fail(error);
      return data ? toRecord(data) : null;
    },

    async applyResult(reference, r) {
      const { error } = await service.rpc("apply_payment_result", {
        p_reference: reference,
        p_status: r.status,
        p_amount_pesewas: r.amountPesewas,
        // Generated RPC types mark every argument non-null; these may be null.
        p_fee_pesewas: r.feePesewas as number,
        p_paid_at: r.paidAt as string,
        p_message: r.message as string,
        p_raw: (r.raw ?? null) as Json,
      });
      if (error) fail(error);
      const after = await this.getByReference(reference);
      if (!after) throw new Error(`payment ${reference} vanished`);
      return after;
    },
  };
}
