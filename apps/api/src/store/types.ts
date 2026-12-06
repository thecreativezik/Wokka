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
  Session,
  Site,
  UpdateMeBody,
  UpdateSiteBody,
} from "@wokka/contracts";
import type { PricedJob, RateCardSnapshot } from "@wokka/core";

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

export interface Deps {
  auth: AuthStore;
  data: DataStore;
  sites: SitesStore;
  jobs: JobsStore;
  now: () => Date;
  webOrigins: string[];
  /** Validate responses against the contract (on outside production). */
  checkResponses: boolean;
}
