import { z } from "zod";
import { Code, Id, IsoDateTime, Money } from "../common";
import {
  IncidentKind,
  IncidentStatus,
  JobStatus,
  PaymentStatus,
  PayoutKind,
  PayoutStatus,
  TaskerStatus,
} from "../enums";
import { OpsPageQuery, opsPage } from "./common";

const ZoneRef = z.object({ code: Code, name: z.string() });
const JobRef = z.object({
  id: Id,
  ref: z.string(),
  siteName: z.string(),
  zone: ZoneRef,
  scheduledStart: IsoDateTime,
});

/** A number this period with the same-length period before, so the screen can show the change. */
export const Metric = z.object({ value: z.number(), previous: z.number() });
export const MoneyMetric = z.object({ value: Money, previous: Money });

// ---------- overview ----------
export const OverviewRange = z.enum(["today", "week"]);
export const OverviewQuery = z.object({ range: OverviewRange.default("today") });

/** GET /ops/overview — the live picture for a range, against the period before it. */
export const OpsOverview = z.object({
  range: OverviewRange,
  from: IsoDateTime,
  to: IsoDateTime,
  jobs: Metric,
  completed: Metric,
  cancelled: Metric,
  gmv: MoneyMetric,
  take: MoneyMetric,
  payoutsOwed: Money,
  openIncidents: z.number().int(),
  noShowRisk: z.number().int(),
  needsTasker: z.number().int(),
  byStatus: z.array(z.object({ status: JobStatus, count: z.number().int() })),
  /** Supply against demand in each zone for the range. */
  zones: z.array(
    z.object({
      zone: ZoneRef,
      jobs: z.number().int(),
      unassigned: z.number().int(),
      activeTaskers: z.number().int(),
    }),
  ),
  /** Hourly for today, daily for the week. */
  series: z.array(z.object({ at: IsoDateTime, jobs: z.number().int(), gmv: Money })),
  /** Jobs needing someone now: no-show risk, needs a tasker today, disputes. */
  attention: z.array(
    JobRef.extend({
      status: JobStatus,
      why: z.enum(["no_show_risk", "needs_tasker", "disputed", "failed_payment"]),
    }),
  ),
  simulated: z.boolean(),
});
export type OpsOverview = z.infer<typeof OpsOverview>;

// ---------- incidents ----------
export const OpsIncident = z.object({
  id: Id,
  kind: IncidentKind,
  status: IncidentStatus,
  description: z.string(),
  outcome: z.string().nullable(),
  createdAt: IsoDateTime,
  resolvedAt: IsoDateTime.nullable(),
  /** Damage cases must be decided within 48 hours of the report. */
  decisionDueAt: IsoDateTime.nullable(),
  reporter: z.object({
    type: z.enum(["customer", "tasker", "staff", "agent", "system"]),
    name: z.string().nullable(),
  }),
  job: JobRef.extend({
    status: JobStatus,
    taskerName: z.string().nullable(),
    customerName: z.string().nullable(),
  }),
  simulated: z.boolean(),
});
export type OpsIncident = z.infer<typeof OpsIncident>;

export const ListOpsIncidentsQuery = OpsPageQuery.extend({
  status: z.enum(["open", "resolved", "all"]).default("open"),
  kind: IncidentKind.optional(),
});
export type ListOpsIncidentsQuery = z.infer<typeof ListOpsIncidentsQuery>;
export const ListOpsIncidentsResponse = opsPage(OpsIncident).extend({
  counts: z.object({
    open: z.number().int(),
    damageDueSoon: z.number().int(),
    resolved: z.number().int(),
  }),
});
export type ListOpsIncidentsResponse = z.infer<typeof ListOpsIncidentsResponse>;

// ---------- taskers ----------
export const OpsTasker = z.object({
  id: Id,
  name: z.string().nullable(),
  phone: z.string().nullable(),
  photoUrl: z.string().nullable(),
  status: TaskerStatus,
  accessLevel: z.number().int(),
  completedJobs: z.number().int(),
  rating: z.number().nullable(),
  ratingsCount: z.number().int(),
  /** Incidents on jobs they were assigned to. */
  incidents: z.number().int(),
  upcomingJobs: z.number().int(),
  zones: z.array(z.string()),
  skills: z.array(z.string()),
  agency: z.string().nullable(),
  joinedAt: IsoDateTime,
  simulated: z.boolean(),
});
export type OpsTasker = z.infer<typeof OpsTasker>;

export const ListOpsTaskersQuery = OpsPageQuery.extend({
  status: z.union([TaskerStatus, z.literal("pipeline"), z.literal("all")]).default("all"),
  q: z.string().trim().max(100).optional(),
});
export type ListOpsTaskersQuery = z.infer<typeof ListOpsTaskersQuery>;
export const ListOpsTaskersResponse = opsPage(OpsTasker).extend({
  counts: z.record(z.string(), z.number().int()),
});
export type ListOpsTaskersResponse = z.infer<typeof ListOpsTaskersResponse>;

// ---------- customers ----------
export const OpsCustomer = z.object({
  /** The business when there is one, else the person. */
  id: Id,
  kind: z.enum(["business", "person"]),
  name: z.string().nullable(),
  contactName: z.string().nullable(),
  phone: z.string().nullable(),
  sites: z.number().int(),
  jobs: z.number().int(),
  spent: Money,
  lastJobAt: IsoDateTime.nullable(),
  openIssues: z.number().int(),
  simulated: z.boolean(),
});
export type OpsCustomer = z.infer<typeof OpsCustomer>;

export const ListOpsCustomersQuery = OpsPageQuery.extend({
  kind: z.enum(["business", "person", "all"]).default("all"),
  q: z.string().trim().max(100).optional(),
});
export type ListOpsCustomersQuery = z.infer<typeof ListOpsCustomersQuery>;
export const ListOpsCustomersResponse = opsPage(OpsCustomer);
export type ListOpsCustomersResponse = z.infer<typeof ListOpsCustomersResponse>;

// ---------- money ----------
export const OpsMoney = z.object({
  collected: Money,
  refunded: Money,
  /** Customer money held for jobs not yet paid out (ledger balance). */
  prepaymentsHeld: Money,
  commissionEarned: Money,
  payouts: z.object({
    pending: z.object({ count: z.number().int(), amount: Money }),
    paid: z.object({ count: z.number().int(), amount: Money }),
    failed: z.object({ count: z.number().int(), amount: Money }),
  }),
  recentPayments: z.array(
    z.object({
      id: Id,
      at: IsoDateTime,
      amount: Money,
      status: PaymentStatus,
      method: z.string().nullable(),
      job: JobRef.nullable(),
      payer: z.string().nullable(),
      simulated: z.boolean(),
    }),
  ),
  recentPayouts: z.array(
    z.object({
      id: Id,
      at: IsoDateTime,
      amount: Money,
      status: PayoutStatus,
      kind: PayoutKind,
      failureReason: z.string().nullable(),
      taskerName: z.string().nullable(),
      job: JobRef.nullable(),
    }),
  ),
  recentRefunds: z.array(
    z.object({
      id: Id,
      at: IsoDateTime,
      amount: Money,
      fromTasker: Money,
      reason: z.string(),
      status: z.string(),
      job: JobRef.nullable(),
      simulated: z.boolean(),
    }),
  ),
  /** Every ledger account's balance in signed pesewas: debits positive, credits negative. Sums to zero. */
  ledger: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      kind: z.string(),
      balancePesewas: z.number().int(),
    }),
  ),
  simulated: z.boolean(),
});
export type OpsMoney = z.infer<typeof OpsMoney>;
