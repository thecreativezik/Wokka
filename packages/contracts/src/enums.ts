import { z } from "zod";

// Mirrors the Postgres enums in supabase/migrations. packages/db has a test that keeps them in sync.

export const JobStatus = z.enum([
  "requested",
  "quoted",
  "paid",
  "assigned",
  "in_progress",
  "completed",
  "confirmed",
  "paid_out",
  "disputed",
  "cancelled",
]);
export type JobStatus = z.infer<typeof JobStatus>;

export const ChannelKind = z.enum(["whatsapp", "telegram", "web"]);
export type ChannelKind = z.infer<typeof ChannelKind>;

export const ActorKind = z.enum([
  "customer",
  "business_member",
  "tasker",
  "agency",
  "ops",
  "agent",
  "system",
]);
export type ActorKind = z.infer<typeof ActorKind>;

export const BusinessRole = z.enum(["owner", "admin", "member"]);
export type BusinessRole = z.infer<typeof BusinessRole>;

export const AgencyRole = z.enum(["owner", "dispatcher"]);
export type AgencyRole = z.infer<typeof AgencyRole>;

export const TaskerStatus = z.enum(["applicant", "vetting", "active", "suspended", "offboarded"]);
export type TaskerStatus = z.infer<typeof TaskerStatus>;

export const PricingModel = z.enum(["rate_card", "quote"]);
export type PricingModel = z.infer<typeof PricingModel>;

export const PricingUnit = z.enum([
  "per_job",
  "per_room",
  "per_sqm",
  "per_kg",
  "per_load",
  "per_item",
  "per_hour",
]);
export type PricingUnit = z.infer<typeof PricingUnit>;

export const CommissionKind = z.enum(["one_off_individual", "one_off_agency", "recurring"]);
export type CommissionKind = z.infer<typeof CommissionKind>;

export const PaymentStatus = z.enum([
  "pending",
  "succeeded",
  "failed",
  "refunded",
  "partially_refunded",
]);
export type PaymentStatus = z.infer<typeof PaymentStatus>;

export const PayoutKind = z.enum(["advance", "balance"]);
export type PayoutKind = z.infer<typeof PayoutKind>;

export const PayoutStatus = z.enum(["pending", "processing", "paid", "failed", "reversed"]);
export type PayoutStatus = z.infer<typeof PayoutStatus>;

export const LedgerAccountKind = z.enum(["asset", "liability", "revenue", "expense"]);
export type LedgerAccountKind = z.infer<typeof LedgerAccountKind>;

/** Ghana mobile money networks, for collection prompts and payouts. */
export const MomoNetwork = z.enum(["mtn", "telecel", "airteltigo"]);
export type MomoNetwork = z.infer<typeof MomoNetwork>;

/** What went wrong on a job. no_show covers a tasker who didn't arrive and was replaced. */
export const IncidentKind = z.enum(["no_show", "quality", "damage", "theft", "other"]);
export type IncidentKind = z.infer<typeof IncidentKind>;

export const IncidentStatus = z.enum(["open", "investigating", "resolved"]);
export type IncidentStatus = z.infer<typeof IncidentStatus>;

export const PhotoKind = z.enum(["before", "after", "issue"]);
export type PhotoKind = z.infer<typeof PhotoKind>;

export const RatingDirection = z.enum(["customer_to_tasker", "tasker_to_customer"]);
export type RatingDirection = z.infer<typeof RatingDirection>;
