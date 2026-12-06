import { z } from "zod";
import { Code, Id, IsoDateTime, Money, PageQuery, Phone, page } from "./common";
import {
  ActorKind,
  ChannelKind,
  IncidentKind,
  IncidentStatus,
  JobStatus,
  MomoNetwork,
  PhotoKind,
} from "./enums";
import { Payment } from "./payments";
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

/** A photo taken on the job. `url` is signed and expires after about an hour; refetch the job to renew. */
export const JobPhoto = z.object({
  id: Id,
  kind: PhotoKind,
  url: z.url(),
  takenAt: IsoDateTime,
});
export type JobPhoto = z.infer<typeof JobPhoto>;

export const JobRating = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().nullable(),
  at: IsoDateTime,
});
export type JobRating = z.infer<typeof JobRating>;

/**
 * Something that went wrong, as the business sees it. A no-show that was covered by a standby
 * tasker appears here as kind "no_show" with an outcome such as "Replaced by a standby tasker".
 */
export const JobIncident = z.object({
  id: Id,
  kind: IncidentKind,
  status: IncidentStatus,
  description: z.string(),
  outcome: z.string().nullable(),
  createdAt: IsoDateTime,
  resolvedAt: IsoDateTime.nullable(),
});
export type JobIncident = z.infer<typeof JobIncident>;

export const JobDetail = JobSummary.extend({
  businessId: Id.nullable(),
  lines: z.array(QuoteLine),
  customerNotes: z.string().nullable(),
  quoteExpiresAt: IsoDateTime.nullable(),
  events: z.array(JobEvent),
  /** When the tasker checked in on arrival (selfie + location), if they have. */
  arrivedAt: IsoDateTime.nullable(),
  photos: z.array(JobPhoto),
  rating: JobRating.nullable(),
  incidents: z.array(JobIncident),
  /**
   * For a `completed` job: when it confirms itself if nobody confirms or reports an issue.
   * Null in every other status.
   */
  autoConfirmAt: IsoDateTime.nullable(),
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

/**
 * Same shape as GET /payments/:paymentId. Paying again within 3 minutes of a pending attempt
 * returns that attempt instead of charging twice.
 */
export const PayJobResponse = Payment;
export type PayJobResponse = z.infer<typeof PayJobResponse>;

/** POST /jobs/:jobId/cancel */
export const CancelJobBody = z.object({
  reason: z.string().trim().min(1).max(500),
});
export type CancelJobBody = z.infer<typeof CancelJobBody>;

/**
 * POST /jobs/:jobId/confirm — the booker confirms a `completed` job is done and rates it.
 * This moves it to `confirmed` and releases the tasker's payout.
 */
export const ConfirmJobBody = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});
export type ConfirmJobBody = z.infer<typeof ConfirmJobBody>;

/**
 * POST /jobs/:jobId/issues — report a problem on an `in_progress` or `completed` job (within the
 * auto-confirm window). Moves the job to `disputed`, holds the payout and opens an incident.
 */
export const ReportIssueBody = z.object({
  kind: IncidentKind.exclude(["no_show"]).default("quality"),
  description: z.string().trim().min(10, "Tell us a little more about what went wrong").max(2000),
});
export type ReportIssueBody = z.infer<typeof ReportIssueBody>;
