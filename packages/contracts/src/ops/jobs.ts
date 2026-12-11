import { z } from "zod";
import { Code, Id, IsoDateTime, Money } from "../common";
import {
  IncidentKind,
  IncidentStatus,
  JobStatus,
  PaymentStatus,
  PayoutKind,
  PayoutStatus,
  PhotoKind,
} from "../enums";
import { QuoteLine } from "../quotes";
import { Can, FieldChange, mutationOf, OpsPageQuery, opsPage, reasonOf } from "./common";

/** Things the console flags on a job so staff notice them. */
export const JobFlag = z.enum([
  "no_show_risk",
  "open_incident",
  "failed_payment",
  "price_adjusted",
]);
export type JobFlag = z.infer<typeof JobFlag>;

/** Who did something: the customer side, the tasker, a staff member, the agent or the system. */
export const TimelineActor = z.object({
  type: z.enum(["customer", "tasker", "staff", "agent", "system"]),
  id: Id.nullable(),
  name: z.string().nullable(),
});
export type TimelineActor = z.infer<typeof TimelineActor>;

const ZoneRef = z.object({ code: Code, name: z.string() });

export const OpsJobListItem = z.object({
  id: Id,
  ref: z.string(),
  status: JobStatus,
  scheduledStart: IsoDateTime,
  category: z.object({ code: Code, name: z.string() }),
  zone: ZoneRef,
  site: z.object({ id: Id, name: z.string() }),
  customer: z.object({
    userId: Id,
    name: z.string().nullable(),
    business: z.object({ id: Id, name: z.string() }).nullable(),
  }),
  tasker: z.object({ id: Id, name: z.string().nullable() }).nullable(),
  total: Money.nullable(),
  flags: z.array(JobFlag),
  simulated: z.boolean(),
  createdAt: IsoDateTime,
});
export type OpsJobListItem = z.infer<typeof OpsJobListItem>;

export const OpsJobSort = z.enum(["start_desc", "start_asc", "created_desc"]);

/**
 * GET /ops/jobs — `q` matches a job code (WK-48213 or 48213), or a customer's or tasker's name or
 * phone. Filters combine with AND.
 */
export const ListOpsJobsQuery = OpsPageQuery.extend({
  q: z.string().trim().max(100).optional(),
  status: z
    .union([JobStatus, z.array(JobStatus)])
    .transform((s) => (Array.isArray(s) ? s : [s]))
    .optional(),
  zone: Code.optional(),
  category: Code.optional(),
  businessId: Id.optional(),
  taskerId: Id.optional(),
  flag: JobFlag.optional(),
  from: IsoDateTime.optional(),
  to: IsoDateTime.optional(),
  sort: OpsJobSort.default("start_desc"),
});
export type ListOpsJobsQuery = z.infer<typeof ListOpsJobsQuery>;

export const ListOpsJobsResponse = opsPage(OpsJobListItem);
export type ListOpsJobsResponse = z.infer<typeof ListOpsJobsResponse>;

const PhotoUrl = z.string().refine((u) => /^(https?:|data:image\/)/.test(u), "image URL");

const base = { id: z.string(), at: IsoDateTime, actor: TimelineActor, simulated: z.boolean() };

/** One entry in a job's story. Sorted oldest first. */
export const TimelineItem = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("event"),
    ...base,
    fromStatus: JobStatus.nullable(),
    toStatus: JobStatus,
    reason: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("photo"),
    ...base,
    photoKind: PhotoKind,
    /** Signed when it comes from storage; `expiresAt` says until when. */
    url: PhotoUrl,
    thumbUrl: PhotoUrl,
    expiresAt: IsoDateTime.nullable(),
  }),
  z.object({
    kind: z.literal("checkin"),
    ...base,
    checkinKind: z.enum(["arrival", "departure"]),
    location: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  }),
  z.object({
    kind: z.literal("payment"),
    ...base,
    status: PaymentStatus,
    amount: Money,
    method: z.string().nullable(),
    failureReason: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("payout"),
    ...base,
    payoutKind: PayoutKind,
    status: PayoutStatus,
    amount: Money,
  }),
  z.object({
    kind: z.literal("incident"),
    ...base,
    incidentId: Id,
    incidentKind: IncidentKind,
    status: IncidentStatus,
    description: z.string(),
    outcome: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("rating"),
    ...base,
    score: z.number().int(),
    comment: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("audit"),
    ...base,
    action: z.string(),
    changes: z.array(FieldChange),
    reason: z.object({ code: z.string(), note: z.string().nullable() }).nullable(),
  }),
  z.object({ kind: z.literal("note"), ...base, body: z.string() }),
  /** WhatsApp messages (phase 6). */
  z.object({
    kind: z.literal("message"),
    ...base,
    direction: z.enum(["in", "out"]),
    text: z.string().nullable(),
    template: z.string().nullable(),
  }),
  /** Job offers to taskers (phase 3). */
  z.object({
    kind: z.literal("offer"),
    ...base,
    taskerName: z.string().nullable(),
    offerStatus: z.enum(["offered", "accepted", "declined", "expired"]),
    declineReason: z.string().nullable(),
  }),
]);
export type TimelineItem = z.infer<typeof TimelineItem>;

/** The actions on a job; `can` on the detail says which are allowed now and why not. */
export const OpsJobAction = z.enum([
  "assign",
  "reassign",
  "standby",
  "cancel",
  "refund",
  "adjust_price",
  "confirm",
  "dispute",
  "note",
]);
export type OpsJobAction = z.infer<typeof OpsJobAction>;

export const OpsJobDetail = z.object({
  header: z.object({
    id: Id,
    ref: z.string(),
    status: JobStatus,
    source: z.string(),
    simulated: z.boolean(),
    customer: z.object({
      userId: Id,
      name: z.string().nullable(),
      /** Masked unless the staff role may see personal data. */
      phone: z.string().nullable(),
      business: z.object({ id: Id, name: z.string() }).nullable(),
    }),
    site: z.object({
      id: Id,
      name: z.string(),
      address: z.string().nullable(),
      landmark: z.string().nullable(),
      location: z.object({ lat: z.number(), lng: z.number() }).nullable(),
      accessNotes: z.string().nullable(),
      zone: ZoneRef,
    }),
    tasker: z
      .object({
        id: Id,
        name: z.string().nullable(),
        phone: z.string().nullable(),
        rating: z.number().nullable(),
        completedJobs: z.number().int(),
        accessLevel: z.number().int(),
      })
      .nullable(),
    schedule: z.object({
      start: IsoDateTime,
      end: IsoDateTime.nullable(),
      leavingAt: IsoDateTime.nullable(),
      checkInAt: IsoDateTime.nullable(),
      completedAt: IsoDateTime.nullable(),
    }),
    customerNotes: z.string().nullable(),
    lines: z.array(QuoteLine),
    money: z.object({
      price: Money.nullable(),
      commission: Money.nullable(),
      taskerPayout: Money.nullable(),
      paid: Money,
      refunded: Money,
    }),
    incidentIds: z.array(Id),
    conversationIds: z.array(Id),
    flags: z.array(JobFlag),
  }),
  timeline: z.array(TimelineItem),
  can: Can,
});
export type OpsJobDetail = z.infer<typeof OpsJobDetail>;

/** GET /ops/jobs/:jobId/candidates — taskers ranked for this job, with the reasons. */
export const OpsCandidate = z.object({
  taskerId: Id,
  name: z.string().nullable(),
  photoUrl: z.string().nullable(),
  zoneMatch: z.boolean(),
  skillMatch: z.boolean(),
  accessLevel: z.number().int(),
  rating: z.number().nullable(),
  completedJobs: z.number().int(),
  /** Other jobs within 3 hours of this one. */
  conflicts: z.array(z.object({ jobId: Id, ref: z.string(), start: IsoDateTime })),
  score: z.number(),
  reasons: z.array(z.string()),
});
export type OpsCandidate = z.infer<typeof OpsCandidate>;

export const OpsCandidatesResponse = z.object({
  items: z.array(OpsCandidate),
  total: z.number().int(),
});
export type OpsCandidatesResponse = z.infer<typeof OpsCandidatesResponse>;

/** GET /ops/search?q= — for the ⌘K palette. */
export const OpsSearchQuery = z.object({ q: z.string().trim().min(2).max(100) });
export const OpsSearchResponse = z.object({
  jobs: z.array(
    z.object({
      id: Id,
      ref: z.string(),
      status: JobStatus,
      scheduledStart: IsoDateTime,
      siteName: z.string(),
    }),
  ),
  people: z.array(
    z.object({
      userId: Id,
      name: z.string().nullable(),
      phone: z.string().nullable(),
      roles: z.array(z.enum(["customer", "tasker", "staff"])),
    }),
  ),
  businesses: z.array(z.object({ id: Id, name: z.string() })),
});
export type OpsSearchResponse = z.infer<typeof OpsSearchResponse>;

// ---------- job actions (POST /ops/jobs/:jobId/...) ----------
// Each takes a reason from its own list plus optional words, and returns the updated detail with
// the audit entry id. Money actions also take an Idempotency-Key header.

export const ReassignReason = z.enum([
  "better_fit",
  "tasker_unavailable",
  "customer_request",
  "other",
]);
export const StandbyReason = z.enum(["no_show", "running_late", "unwell", "other"]);
export const CancelReason = z.enum([
  "customer_request",
  "no_tasker",
  "duplicate",
  "payment_problem",
  "other",
]);
export const RefundReason = z.enum(["quality", "no_show", "damage", "goodwill", "other"]);
export const PriceReason = z.enum(["quote_error", "extra_work", "discount", "other"]);
export type ReassignReason = z.infer<typeof ReassignReason>;
export type StandbyReason = z.infer<typeof StandbyReason>;
export type CancelReason = z.infer<typeof CancelReason>;
export type RefundReason = z.infer<typeof RefundReason>;
export type PriceReason = z.infer<typeof PriceReason>;

/** Human wording for every reason code, so the console's selects and the audit log agree. */
export const REASON_LABELS: Record<string, string> = {
  better_fit: "Better fit for the job",
  tasker_unavailable: "Tasker can't make it",
  customer_request: "Customer asked",
  no_show: "Tasker didn't show",
  running_late: "Tasker running late",
  unwell: "Tasker unwell",
  no_tasker: "No tasker available",
  duplicate: "Duplicate booking",
  payment_problem: "Payment problem",
  quality: "Work not up to standard",
  damage: "Damage",
  goodwill: "Goodwill",
  quote_error: "Quote was wrong",
  extra_work: "Extra work agreed",
  discount: "Discount",
  dispatch: "Dispatched",
  cancelled: "Cancelled after payment",
  decided: "We decided the real number",
  experiment: "Trying it for a while",
  correction: "Fixing a mistake",
  incident: "Incident",
  maintenance: "Maintenance",
  capacity: "Not enough taskers",
  test: "Testing",
  other: "Other",
};

/** assign (paid job) and reassign (assigned job): the tasker picked from the candidates. */
export const OpsAssignBody = z.object({
  taskerId: Id,
  reason: reasonOf(ReassignReason).optional(),
});
export type OpsAssignBody = z.infer<typeof OpsAssignBody>;

/** standby: the assigned tasker can't come; taskerId omitted = the best free candidate. */
export const OpsStandbyBody = z.object({
  taskerId: Id.optional(),
  reason: reasonOf(StandbyReason),
});
export type OpsStandbyBody = z.infer<typeof OpsStandbyBody>;

/** cancel: open jobs only; anything paid is refunded in full first. */
export const OpsCancelBody = z.object({ reason: reasonOf(CancelReason) });
export type OpsCancelBody = z.infer<typeof OpsCancelBody>;

export const OpsRefundBody = z.object({ amount: Money, reason: reasonOf(RefundReason) });
export type OpsRefundBody = z.infer<typeof OpsRefundBody>;

export const DryRunQuery = z.object({
  dryRun: z
    .enum(["1", "0", "true", "false"])
    .optional()
    .transform((v) => v === "1" || v === "true"),
});

/** Where a refund comes from. A dry run returns only this, so confirm dialogs show real numbers. */
export const RefundPreview = z.object({
  customerGets: Money,
  fromTasker: Money,
  fromCommission: Money,
  leftToRefund: Money,
  /** Demo money: nothing reaches a processor. */
  simulated: z.boolean(),
});
export type RefundPreview = z.infer<typeof RefundPreview>;

export const OpsRefundResponse = z.object({
  preview: RefundPreview,
  item: OpsJobDetail.nullable(),
  auditId: z.number().int().nullable(),
});
export type OpsRefundResponse = z.infer<typeof OpsRefundResponse>;

/** Before payment only; after payment the tool is a refund. */
export const OpsAdjustPriceBody = z.object({ price: Money, reason: reasonOf(PriceReason) });
export type OpsAdjustPriceBody = z.infer<typeof OpsAdjustPriceBody>;

export const OpsNoteBody = z.object({
  body: z.string().trim().min(1, "Write the note first").max(2000),
});
export type OpsNoteBody = z.infer<typeof OpsNoteBody>;

export const OpsJobMutation = mutationOf(OpsJobDetail);
export type OpsJobMutation = z.infer<typeof OpsJobMutation>;
