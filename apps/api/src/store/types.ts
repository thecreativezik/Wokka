import type {
  ActorKind,
  BusinessSummary,
  CreateBusinessBody,
  CreateSiteBody,
  JobDetail,
  JobStatus,
  ListJobsQuery,
  ListJobsResponse,
  MeResponse,
  Payment,
  PaymentNextAction,
  PaymentStatus,
  Session,
  Site,
  UpdateMeBody,
  UpdateSiteBody,
} from "@wokka/contracts";
import type { PricedJob, RateCardSnapshot } from "@wokka/core";
import type { PaymentGateway } from "../payments/gateway";

/** The logged-in caller. accessToken is passed on so database reads run under RLS. */
export interface AuthUser {
  id: string;
  accessToken: string;
}

export interface AuthStore {
  /** Sends a one-time code. Throws HttpError on rate limits or delivery problems. */
  requestOtp(phone: string): Promise<void>;
  verifyOtp(phone: string, code: string): Promise<Session>;
  refresh(refreshToken: string): Promise<Session>;
  /** Returns the user id for a valid, unexpired access token, else null. */
  verifyAccessToken(token: string): Promise<string | null>;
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

export interface Deps {
  auth: AuthStore;
  data: DataStore;
  sites: SitesStore;
  jobs: JobsStore;
  payments: PaymentsStore;
  /** null when no payment provider is configured: pay endpoints answer 503. */
  gateway: PaymentGateway | null;
  /** Domain for the placeholder emails Paystack requires (we don't collect emails). */
  paymentEmailDomain: string;
  now: () => Date;
  webOrigins: string[];
  /** Validate responses against the contract (on outside production). */
  checkResponses: boolean;
}
