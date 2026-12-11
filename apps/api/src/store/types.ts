import type {
  ActorKind,
  AuditEntry,
  BusinessSummary,
  CommissionKind,
  CreateBusinessBody,
  CreateSiteBody,
  IncidentKind,
  JobDetail,
  JobStatus,
  ListAuditQuery,
  ListAuditResponse,
  ListJobsQuery,
  ListJobsResponse,
  MeResponse,
  OpsCounts,
  Payment,
  PaymentNextAction,
  PaymentStatus,
  Session,
  Setting,
  Site,
  StaffRole,
  StaffStatus,
  UpdateMeBody,
  UpdateSiteBody,
} from "@wokka/contracts";
import type { PricedJob, RateCardSnapshot } from "@wokka/core";
import type { PaymentGateway } from "../payments/gateway";
import type { OpsAreasReader } from "./ops-areas";
import type { OpsJobActions } from "./ops-job-actions";
import type { OpsJobsReader } from "./ops-jobs";

/** The logged-in caller. accessToken is passed on so database reads run under RLS. */
export interface AuthUser {
  id: string;
  accessToken: string;
  sessionId: string | null;
  aal: string | null;
}

/** A staff member calling a console route, after the staff, 2FA and capability checks. */
export interface StaffContext {
  userId: string;
  role: StaffRole;
}

export interface VerifiedToken {
  userId: string;
  /** Supabase session id (claim session_id). */
  sessionId: string | null;
  /** Authenticator assurance level: "aal2" once a second factor (TOTP) was passed. */
  aal: string | null;
}

export interface AuthStore {
  /** Sends a one-time code. Throws HttpError on rate limits or delivery problems. */
  requestOtp(phone: string): Promise<void>;
  verifyOtp(phone: string, code: string): Promise<Session>;
  refresh(refreshToken: string): Promise<Session>;
  /** Checks an access token; null when it's invalid or expired. */
  verifyAccessToken(token: string): Promise<VerifiedToken | null>;
}

export interface SiteRef {
  id: string;
  businessId: string | null;
  zoneId: string | null;
}

export interface DataStore {
  /** Active rate card with enabled zones and categories (public data). */
  loadRateCard(): Promise<RateCardSnapshot>;
  getMe(user: AuthUser): Promise<MeResponse>;
  updateMe(user: AuthUser, body: UpdateMeBody): Promise<void>;
  createBusiness(user: AuthUser, body: CreateBusinessBody): Promise<BusinessSummary>;
  /** A site the user can see (RLS), or null. */
  getSite(user: AuthUser, siteId: string): Promise<SiteRef | null>;
}

export interface SitesStore {
  /** null when the user isn't a member of the business. */
  list(user: AuthUser, businessId: string): Promise<Site[] | null>;
  create(user: AuthUser, businessId: string, body: CreateSiteBody): Promise<Site>;
  /** null when the site doesn't exist or the user can't edit it. */
  update(user: AuthUser, siteId: string, body: UpdateSiteBody): Promise<Site | null>;
}

export interface NewJob {
  customerUserId: string;
  businessId: string | null;
  siteId: string;
  scheduledStart: string;
  quoteExpiresAt: string;
  customerNotes: string | null;
  actorKind: ActorKind;
  priced: PricedJob;
}

/** What the API needs to decide whether a user may act on a job. */
export interface JobRef {
  id: string;
  status: JobStatus;
  customerUserId: string;
  businessId: string | null;
}

export interface JobsStore {
  create(job: NewJob): Promise<string>;
  list(user: AuthUser, query: ListJobsQuery): Promise<ListJobsResponse>;
  get(user: AuthUser, jobId: string): Promise<JobDetail | null>;
  /** A job the user can see (RLS), or null. */
  getRef(user: AuthUser, jobId: string): Promise<JobRef | null>;
  isBusinessMember(user: AuthUser, businessId: string): Promise<boolean>;
  cancel(
    jobId: string,
    by: { userId: string; actorKind: ActorKind },
    reason: string,
  ): Promise<void>;
}

export interface JobForPayment {
  id: string;
  ref: string;
  status: JobStatus;
  pricePesewas: number | null;
  quoteExpiresAt: string | null;
  siteId: string;
  businessId: string | null;
  customerUserId: string;
  categoryCode: string;
  scheduledStart: string;
  lines: { rateItemId: string; quantity: number }[];
}

export interface NewPayment {
  jobId: string;
  businessId: string | null;
  payerUserId: string;
  reference: string;
  amountPesewas: number;
}

/** Payment plus the provider reference, which never leaves the API. */
export type PaymentRecord = Payment & { reference: string };

export interface PaymentResultInput {
  status: PaymentStatus;
  amountPesewas: number;
  feePesewas: number | null;
  paidAt: string | null;
  message: string | null;
  raw: unknown;
}

export interface PaymentsStore {
  getJobForPayment(user: AuthUser, jobId: string): Promise<JobForPayment | null>;
  extendQuote(jobId: string, expiresAt: string): Promise<void>;
  /** A pending attempt for this job created after `since`, to avoid double charges. */
  findRecentPending(jobId: string, since: Date): Promise<PaymentRecord | null>;
  create(payment: NewPayment): Promise<PaymentRecord>;
  setNextStep(
    reference: string,
    step: { nextAction: PaymentNextAction | null; displayText: string | null },
  ): Promise<PaymentRecord>;
  /** A payment the user can see (RLS), or null. */
  get(user: AuthUser, paymentId: string): Promise<PaymentRecord | null>;
  getByReference(reference: string): Promise<PaymentRecord | null>;
  /** Applies a provider verdict atomically (ledger, job status). Idempotent. */
  applyResult(reference: string, result: PaymentResultInput): Promise<PaymentRecord>;
}

export interface LifecycleJob {
  id: string;
  status: JobStatus;
  pricePesewas: number | null;
  assignedTaskerId: string | null;
  businessId: string | null;
  customerUserId: string;
}

export interface Split {
  commissionRuleId: string;
  commissionPesewas: number;
  payoutPesewas: number;
}

export interface Actor {
  kind: ActorKind;
  userId: string | null;
}

/**
 * The job lifecycle after payment. Service-role writes through the database functions in
 * *_job_lifecycle.sql; a step attempted from the wrong status throws HttpError 422 wrong_status.
 */
export interface LifecycleStore {
  get(jobId: string): Promise<LifecycleJob | null>;
  commissionRule(kind: CommissionKind): Promise<{ id: string; rateBps: number }>;
  taskerAgency(taskerId: string): Promise<string | null>;
  assign(
    jobId: string,
    taskerId: string,
    split: Split,
    actor: Actor,
    reason: string,
  ): Promise<void>;
  replaceNoShow(jobId: string, standbyTaskerId: string, split: Split, actor: Actor): Promise<void>;
  checkIn(jobId: string, at: Date, beforePhotoUrls: string[]): Promise<void>;
  complete(jobId: string, at: Date, afterPhotoUrls: string[]): Promise<void>;
  confirm(
    jobId: string,
    actor: Actor,
    rating: { score: number; comment: string | null } | null,
    reason: string,
  ): Promise<void>;
  reportIssue(jobId: string, kind: IncidentKind, description: string, actor: Actor): Promise<void>;
}

export interface DemoSettings {
  otpCode: string;
  approvePaymentAfterSeconds: number;
  failingPaymentPhone: string;
  paymentOtpCode: string;
  /** Creates (once) and returns the demo taskers: primary and standby. */
  ensureTaskers(): Promise<{ primary: string; standby: string }>;
  /** Seeds a demo business with sites and a week of jobs for this user. */
  seed(user: AuthUser): Promise<{ businessId: string; siteIds: string[]; jobIds: string[] }>;
  /** Builds the whole demo marketplace for the ops console (once per database). */
  seedMarketplace(): Promise<{
    alreadySeeded: boolean;
    created: { taskers: number; customers: number; businesses: number; jobs: number };
  }>;
}

export interface StaffRecord {
  userId: string;
  role: StaffRole;
  status: StaffStatus;
  name: string | null;
  phone: string | null;
}

/** The console's own data: staff, sessions, settings, audit. Service-role reads and writes. */
export interface OpsStore {
  getStaff(userId: string): Promise<StaffRecord | null>;
  /** Adds or changes a staff member (audited). */
  setStaff(
    userId: string,
    role: StaffRole,
    status: StaffStatus,
    by: string,
    reason: string,
  ): Promise<void>;
  isSessionVerified(sessionId: string, userId: string, now: Date): Promise<boolean>;
  recordVerifiedSession(
    sessionId: string,
    userId: string,
    method: "demo" | "totp",
    expiresAt: Date,
  ): Promise<void>;
  touch(userId: string, at: Date): Promise<void>;
  listStaff(): Promise<
    {
      userId: string;
      name: string | null;
      phone: string | null;
      role: StaffRole;
      status: StaffStatus;
      lastSeenAt: string | null;
      joinedAt: string;
    }[]
  >;
  listSettings(): Promise<Setting[]>;
  /** Throws HttpError 409 version_conflict or 404 not_found. */
  updateSetting(
    key: string,
    value: unknown,
    expectedVersion: number,
    staffUserId: string,
    reason: { code: string; note?: string | undefined },
  ): Promise<{ item: Setting; auditId: number }>;
  listAudit(query: ListAuditQuery): Promise<ListAuditResponse>;
  counts(now: Date): Promise<OpsCounts>;
  /** Settings as plain values, cached briefly. */
  settingValues(): Promise<Record<string, unknown>>;
}

export type { AuditEntry };

export interface Deps {
  auth: AuthStore;
  data: DataStore;
  sites: SitesStore;
  jobs: JobsStore;
  payments: PaymentsStore;
  lifecycle: LifecycleStore;
  ops: OpsStore;
  opsJobs: OpsJobsReader;
  opsActions: OpsJobActions;
  opsAreas: OpsAreasReader;
  /** Non-null only in demo mode (never in production). */
  demo: DemoSettings | null;
  /** null when no payment provider is configured: pay endpoints answer 503. */
  gateway: PaymentGateway | null;
  /** Domain for the placeholder emails Paystack requires (we don't collect emails). */
  paymentEmailDomain: string;
  now: () => Date;
  webOrigins: string[];
  /** Validate responses against the contract (on outside production). */
  checkResponses: boolean;
}
