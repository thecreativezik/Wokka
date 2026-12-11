import { z } from "zod";
import {
  MeResponse,
  RefreshBody,
  RequestOtpBody,
  RequestOtpResponse,
  Session,
  UpdateMeBody,
  VerifyOtpBody,
} from "./auth";
import { BusinessSummary, CreateBusinessBody } from "./businesses";
import { CatalogueQuery, CatalogueResponse } from "./catalogue";
import { Id } from "./common";
import { AppConfig, DemoJobActionBody, DemoSeedResponse } from "./demo";
import { HealthResponse } from "./health";
import { InvoiceDetail, ListInvoicesResponse, Receipt } from "./invoices";
import {
  CancelJobBody,
  ConfirmJobBody,
  CreateJobBody,
  JobDetail,
  ListJobsQuery,
  ListJobsResponse,
  PayJobBody,
  PayJobResponse,
  ReportIssueBody,
} from "./jobs";
import {
  type Capability,
  ControlMutation,
  ListAuditQuery,
  ListAuditResponse,
  ListControlsResponse,
  ListOpsJobsQuery,
  ListOpsJobsResponse,
  ListSettingsResponse,
  OpsCandidatesResponse,
  OpsCounts,
  OpsDemoJoinBody,
  OpsDemoSeedResponse,
  OpsJobDetail,
  OpsMe,
  OpsSearchQuery,
  OpsSearchResponse,
  OpsTwoFactorBody,
  SettingMutation,
  UpdateControlBody,
  UpdateSettingBody,
} from "./ops";
import { Payment, SubmitPaymentOtpBody } from "./payments";
import { QuoteRequest, QuoteResponse } from "./quotes";
import {
  CreateScheduleBody,
  ListSchedulesResponse,
  Schedule,
  UpdateScheduleBody,
} from "./schedules";
import { CreateSiteBody, ListSitesResponse, Site, UpdateSiteBody } from "./sites";
import { InviteMemberBody, ListMembersResponse, UpdateMemberBody } from "./team";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export interface RouteDef {
  method: HttpMethod;
  /** Express-style path; `:name` segments are described by `params`. */
  path: string;
  /**
   * "user" routes need `Authorization: Bearer <accessToken>`. "staff" routes (the console) also
   * need an active staff member, a passed second factor (unless twoFactor is false) and the
   * route's capability.
   */
  auth: "public" | "user" | "staff";
  capability?: Capability;
  /** Staff routes only: false lets the route run before the second factor (e.g. /ops/me). */
  twoFactor?: boolean;
  summary: string;
  params?: z.ZodObject;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
  /** HTTP status on success. */
  status: 200 | 201 | 202 | 204;
  /** false = contract agreed, endpoint not built yet. Build against a mock. */
  live: boolean;
}

const BusinessParams = z.object({ businessId: Id });
const SiteParams = z.object({ siteId: Id });
const JobParams = z.object({ jobId: Id });
const PaymentParams = z.object({ paymentId: Id });
const MemberParams = z.object({ businessId: Id, memberId: Id });
const ScheduleParams = z.object({ scheduleId: Id });
const InvoiceParams = z.object({ invoiceId: Id });
const KeyParams = z.object({ key: z.string().regex(/^[a-z0-9_.]+$/) });

/**
 * Every apps/api endpoint. This is the handshake between backend and frontend: the backend
 * adds or changes an entry first, the frontend builds its client and mocks from it.
 */
export const routes = {
  config: {
    method: "GET",
    path: "/config",
    auth: "public",
    summary: "Public app settings, including whether demo mode is on",
    response: AppConfig,
    status: 200,
    live: true,
  },
  health: {
    method: "GET",
    path: "/health",
    auth: "public",
    summary: "Liveness check",
    response: HealthResponse,
    status: 200,
    live: true,
  },

  // ---------- auth ----------
  requestOtp: {
    method: "POST",
    path: "/auth/otp",
    auth: "public",
    summary: "Send a one-time login code to a phone number on WhatsApp",
    body: RequestOtpBody,
    response: RequestOtpResponse,
    status: 202,
    live: true,
  },
  verifyOtp: {
    method: "POST",
    path: "/auth/verify",
    auth: "public",
    summary: "Exchange the code for a session",
    body: VerifyOtpBody,
    response: Session,
    status: 200,
    live: true,
  },
  refreshSession: {
    method: "POST",
    path: "/auth/refresh",
    auth: "public",
    summary: "Swap a refresh token for a new session",
    body: RefreshBody,
    response: Session,
    status: 200,
    live: true,
  },
  me: {
    method: "GET",
    path: "/me",
    auth: "user",
    summary: "The logged-in user, their businesses, agencies and tasker record",
    response: MeResponse,
    status: 200,
    live: true,
  },
  updateMe: {
    method: "PATCH",
    path: "/me",
    auth: "user",
    summary: "Update the logged-in user's name",
    body: UpdateMeBody,
    response: MeResponse,
    status: 200,
    live: true,
  },

  // ---------- catalogue and pricing ----------
  catalogue: {
    method: "GET",
    path: "/catalogue",
    auth: "public",
    summary: "Enabled zones and categories with the active rate card",
    query: CatalogueQuery,
    response: CatalogueResponse,
    status: 200,
    live: true,
  },
  quote: {
    method: "POST",
    path: "/quotes",
    auth: "user",
    summary: "Price a job from the rate card without booking it",
    body: QuoteRequest,
    response: QuoteResponse,
    status: 200,
    live: true,
  },

  // ---------- businesses ----------
  createBusiness: {
    method: "POST",
    path: "/businesses",
    auth: "user",
    summary: "Create a business; the caller becomes its owner",
    body: CreateBusinessBody,
    response: BusinessSummary,
    status: 201,
    live: true,
  },

  // ---------- sites ----------
  listSites: {
    method: "GET",
    path: "/businesses/:businessId/sites",
    auth: "user",
    summary: "A business's sites",
    params: BusinessParams,
    response: ListSitesResponse,
    status: 200,
    live: true,
  },
  createSite: {
    method: "POST",
    path: "/businesses/:businessId/sites",
    auth: "user",
    summary: "Add a site to a business",
    params: BusinessParams,
    body: CreateSiteBody,
    response: Site,
    status: 201,
    live: true,
  },
  updateSite: {
    method: "PATCH",
    path: "/sites/:siteId",
    auth: "user",
    summary: "Edit a site",
    params: SiteParams,
    body: UpdateSiteBody,
    response: Site,
    status: 200,
    live: true,
  },

  // ---------- jobs ----------
  listJobs: {
    method: "GET",
    path: "/jobs",
    auth: "user",
    summary: "Jobs the user can see, by scheduled start; filter by business, status and dates",
    query: ListJobsQuery,
    response: ListJobsResponse,
    status: 200,
    live: true,
  },
  getJob: {
    method: "GET",
    path: "/jobs/:jobId",
    auth: "user",
    summary: "One job with its line items and status history",
    params: JobParams,
    response: JobDetail,
    status: 200,
    live: true,
  },
  createJob: {
    method: "POST",
    path: "/jobs",
    auth: "user",
    summary: "Book a job; the server prices it and it waits for payment",
    body: CreateJobBody,
    response: JobDetail,
    status: 201,
    live: true,
  },
  payJob: {
    method: "POST",
    path: "/jobs/:jobId/pay",
    auth: "user",
    summary: "Send a mobile money prompt for a quoted job",
    params: JobParams,
    body: PayJobBody,
    response: PayJobResponse,
    status: 202,
    live: true,
  },
  cancelJob: {
    method: "POST",
    path: "/jobs/:jobId/cancel",
    auth: "user",
    summary: "Cancel a job before it starts",
    params: JobParams,
    body: CancelJobBody,
    response: JobDetail,
    status: 200,
    live: true,
  },
  getPayment: {
    method: "GET",
    path: "/payments/:paymentId",
    auth: "user",
    summary: "A payment's status; checks with the provider while it's pending",
    params: PaymentParams,
    response: Payment,
    status: 200,
    live: true,
  },
  submitPaymentOtp: {
    method: "POST",
    path: "/payments/:paymentId/otp",
    auth: "user",
    summary: "Send the network's one-time code for a payment that asked for one",
    params: PaymentParams,
    body: SubmitPaymentOtpBody,
    response: Payment,
    status: 200,
    live: true,
  },

  // ---------- after the job ----------
  confirmJob: {
    method: "POST",
    path: "/jobs/:jobId/confirm",
    auth: "user",
    summary: "Confirm a completed job and rate it; releases the payout",
    params: JobParams,
    body: ConfirmJobBody,
    response: JobDetail,
    status: 200,
    live: true,
  },
  reportIssue: {
    method: "POST",
    path: "/jobs/:jobId/issues",
    auth: "user",
    summary: "Report a problem; the job becomes disputed and the payout is held",
    params: JobParams,
    body: ReportIssueBody,
    response: JobDetail,
    status: 201,
    live: true,
  },

  // ---------- team ----------
  listMembers: {
    method: "GET",
    path: "/businesses/:businessId/members",
    auth: "user",
    summary: "The business's team and pending invitations",
    params: BusinessParams,
    response: ListMembersResponse,
    status: 200,
    live: false,
  },
  inviteMember: {
    method: "POST",
    path: "/businesses/:businessId/members",
    auth: "user",
    summary: "Invite someone by phone (owners and admins)",
    params: BusinessParams,
    body: InviteMemberBody,
    response: ListMembersResponse,
    status: 201,
    live: false,
  },
  updateMember: {
    method: "PATCH",
    path: "/businesses/:businessId/members/:memberId",
    auth: "user",
    summary: "Change a member's role",
    params: MemberParams,
    body: UpdateMemberBody,
    response: ListMembersResponse,
    status: 200,
    live: false,
  },
  removeMember: {
    method: "DELETE",
    path: "/businesses/:businessId/members/:memberId",
    auth: "user",
    summary: "Remove a member or cancel an invitation; the last owner can't be removed",
    params: MemberParams,
    response: ListMembersResponse,
    status: 200,
    live: false,
  },

  // ---------- schedules (recurring visits) ----------
  listSchedules: {
    method: "GET",
    path: "/businesses/:businessId/schedules",
    auth: "user",
    summary: "The business's recurring visit schedules",
    params: BusinessParams,
    response: ListSchedulesResponse,
    status: 200,
    live: false,
  },
  createSchedule: {
    method: "POST",
    path: "/businesses/:businessId/schedules",
    auth: "user",
    summary: "Set up recurring visits for a site",
    params: BusinessParams,
    body: CreateScheduleBody,
    response: Schedule,
    status: 201,
    live: false,
  },
  updateSchedule: {
    method: "PATCH",
    path: "/schedules/:scheduleId",
    auth: "user",
    summary: "Change, pause or resume a schedule",
    params: ScheduleParams,
    body: UpdateScheduleBody,
    response: Schedule,
    status: 200,
    live: false,
  },
  endSchedule: {
    method: "DELETE",
    path: "/schedules/:scheduleId",
    auth: "user",
    summary: "End a schedule; visits already booked stay booked",
    params: ScheduleParams,
    response: Schedule,
    status: 200,
    live: false,
  },

  // ---------- invoices and receipts ----------
  listInvoices: {
    method: "GET",
    path: "/businesses/:businessId/invoices",
    auth: "user",
    summary: "Monthly statements, newest first",
    params: BusinessParams,
    response: ListInvoicesResponse,
    status: 200,
    live: false,
  },
  getInvoice: {
    method: "GET",
    path: "/invoices/:invoiceId",
    auth: "user",
    summary: "One statement with its jobs",
    params: InvoiceParams,
    response: InvoiceDetail,
    status: 200,
    live: false,
  },
  getReceipt: {
    method: "GET",
    path: "/jobs/:jobId/receipt",
    auth: "user",
    summary: "Receipt for a paid job",
    params: JobParams,
    response: Receipt,
    status: 200,
    live: false,
  },

  // ---------- demo mode only (404 otherwise) ----------
  demoJobAction: {
    method: "POST",
    path: "/demo/jobs/:jobId/actions",
    auth: "user",
    summary: "Demo: move a job through its lifecycle as ops or the tasker would",
    params: JobParams,
    body: DemoJobActionBody,
    response: JobDetail,
    status: 200,
    live: true,
  },
  demoSeed: {
    method: "POST",
    path: "/demo/seed",
    auth: "user",
    summary: "Demo: create a business with sites and a week of jobs for the caller",
    response: DemoSeedResponse,
    status: 201,
    live: true,
  },

  // ---------- operations console (staff only) ----------
  opsMe: {
    method: "GET",
    path: "/ops/me",
    auth: "staff",
    twoFactor: false,
    summary: "The signed-in staff member, role, capabilities and 2FA state",
    response: OpsMe,
    status: 200,
    live: true,
  },
  opsTwoFactor: {
    method: "POST",
    path: "/ops/auth/2fa",
    auth: "staff",
    twoFactor: false,
    summary: "Pass the second factor for this session (demo code in demo mode)",
    body: OpsTwoFactorBody,
    response: OpsMe,
    status: 200,
    live: true,
  },
  opsCounts: {
    method: "GET",
    path: "/ops/counts",
    auth: "staff",
    capability: "view",
    summary: "Navigation badge counts",
    response: OpsCounts,
    status: 200,
    live: true,
  },
  opsSettings: {
    method: "GET",
    path: "/ops/settings",
    auth: "staff",
    capability: "view",
    summary: "Every setting with its current version",
    response: ListSettingsResponse,
    status: 200,
    live: true,
  },
  opsUpdateSetting: {
    method: "POST",
    path: "/ops/settings/:key",
    auth: "staff",
    capability: "settings.edit",
    summary: "Save a new version of a setting",
    params: KeyParams,
    body: UpdateSettingBody,
    response: SettingMutation,
    status: 200,
    live: true,
  },
  opsControls: {
    method: "GET",
    path: "/ops/controls",
    auth: "staff",
    capability: "view",
    summary: "Kill switches, what each one does today, and demo mode status",
    response: ListControlsResponse,
    status: 200,
    live: true,
  },
  opsUpdateControl: {
    method: "POST",
    path: "/ops/controls/:key",
    auth: "staff",
    summary: "Flip a kill switch (capability depends on the switch)",
    params: KeyParams,
    body: UpdateControlBody,
    response: ControlMutation,
    status: 200,
    live: true,
  },
  opsAudit: {
    method: "GET",
    path: "/ops/audit",
    auth: "staff",
    capability: "audit.view",
    summary: "The audit log, newest first",
    query: ListAuditQuery,
    response: ListAuditResponse,
    status: 200,
    live: true,
  },
  opsSearch: {
    method: "GET",
    path: "/ops/search",
    auth: "staff",
    capability: "view",
    summary: "Search job codes, people and businesses",
    query: OpsSearchQuery,
    response: OpsSearchResponse,
    status: 200,
    live: true,
  },
  opsJobs: {
    method: "GET",
    path: "/ops/jobs",
    auth: "staff",
    capability: "view",
    summary: "Every job, searchable and filterable",
    query: ListOpsJobsQuery,
    response: ListOpsJobsResponse,
    status: 200,
    live: true,
  },
  opsJob: {
    method: "GET",
    path: "/ops/jobs/:jobId",
    auth: "staff",
    capability: "view",
    summary: "A job's header, full timeline and the actions allowed now",
    params: JobParams,
    response: OpsJobDetail,
    status: 200,
    live: true,
  },
  opsJobCandidates: {
    method: "GET",
    path: "/ops/jobs/:jobId/candidates",
    auth: "staff",
    capability: "view",
    summary: "Taskers ranked for this job, with reasons",
    params: JobParams,
    response: OpsCandidatesResponse,
    status: 200,
    live: true,
  },
  opsDemoJoin: {
    method: "POST",
    path: "/ops/demo/join",
    auth: "user",
    summary: "Demo: become a staff member with this role, or switch role",
    body: OpsDemoJoinBody,
    response: OpsMe,
    status: 200,
    live: true,
  },
  opsDemoSeed: {
    method: "POST",
    path: "/ops/demo/seed",
    auth: "staff",
    capability: "staff.manage",
    summary: "Demo: build the demo marketplace (once per database)",
    response: OpsDemoSeedResponse,
    status: 201,
    live: true,
  },
} as const satisfies Record<string, RouteDef>;

export type Routes = typeof routes;
export type RouteName = keyof Routes;
