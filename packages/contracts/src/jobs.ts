import { z } from "zod";
import { Code, Id, IsoDateTime, Money, PageQuery, Phone, page } from "./common";
import { ActorKind, ChannelKind, JobStatus, MomoNetwork, PaymentStatus } from "./enums";
import { QuoteItemInput, QuoteLine } from "./quotes";

/** What a customer sees about the person doing the job. */
export const TaskerCard = z.object({
  name: z.string(),
  photoUrl: z.url().nullable(),
});
export type TaskerCard = z.infer<typeof TaskerCard>;

export const JobSummary = z.object({
  id: Id,
  ref: z.string(),
  status: JobStatus,
  source: ChannelKind,
  category: z.object({ code: Code, name: z.string() }),
  site: z.object({ id: Id, name: z.string() }),
  scheduledStart: IsoDateTime,
  scheduledEnd: IsoDateTime.nullable(),
  total: Money.nullable(),
  tasker: TaskerCard.nullable(),
});
export type JobSummary = z.infer<typeof JobSummary>;

export const JobEvent = z.object({
  fromStatus: JobStatus.nullable(),
  toStatus: JobStatus,
  actorKind: ActorKind,
  reason: z.string().nullable(),
  at: IsoDateTime,
});
export type JobEvent = z.infer<typeof JobEvent>;

export const JobDetail = JobSummary.extend({
  businessId: Id.nullable(),
  lines: z.array(QuoteLine),
  customerNotes: z.string().nullable(),
  quoteExpiresAt: IsoDateTime.nullable(),
  events: z.array(JobEvent),
});
export type JobDetail = z.infer<typeof JobDetail>;

/**
 * POST /jobs — book a job. The server reprices from the rate card; the client never sends a
 * price. The job is created as `quoted` and is confirmed only once payment succeeds.
 */
export const CreateJobBody = z.object({
  businessId: Id.optional(),
  siteId: Id,
  categoryCode: Code,
  scheduledStart: z.iso.datetime({ offset: true }),
  items: z.array(QuoteItemInput).min(1),
  customerNotes: z.string().trim().max(2000).optional(),
});
export type CreateJobBody = z.infer<typeof CreateJobBody>;

/** GET /jobs */
export const ListJobsQuery = PageQuery.extend({
  businessId: Id.optional(),
  status: z
    .union([JobStatus, z.array(JobStatus)])
    .transform((s) => (Array.isArray(s) ? s : [s]))
    .optional(),
  /** Inclusive start, exclusive end, on scheduledStart. */
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  /** "asc" for upcoming work, "desc" (default) for history. */
  order: z.enum(["asc", "desc"]).default("desc"),
});
export type ListJobsQuery = z.infer<typeof ListJobsQuery>;

export const ListJobsResponse = page(JobSummary);
export type ListJobsResponse = z.infer<typeof ListJobsResponse>;

/** POST /jobs/:jobId/pay — send a mobile money prompt to the payer's phone. */
export const PayJobBody = z.object({
  method: z.literal("mobile_money"),
  phone: Phone,
  network: MomoNetwork,
});
export type PayJobBody = z.infer<typeof PayJobBody>;

export const PayJobResponse = z.object({
  paymentId: Id,
  status: PaymentStatus,
  /** Show this to the payer, e.g. "Approve the prompt on your phone". */
  displayText: z.string(),
});
export type PayJobResponse = z.infer<typeof PayJobResponse>;

/** POST /jobs/:jobId/cancel */
export const CancelJobBody = z.object({
  reason: z.string().trim().min(1).max(500),
});
export type CancelJobBody = z.infer<typeof CancelJobBody>;
