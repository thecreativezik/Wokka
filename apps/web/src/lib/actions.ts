"use server";

import type {
  BusinessRole,
  CatalogueResponse,
  CreateJobBody,
  CreateScheduleBody,
  CreateSiteBody,
  DemoJobAction,
  IncidentKind,
  JobDetail,
  ListJobsResponse,
  ListMembersResponse,
  MomoNetwork,
  Payment,
  QuoteRequest,
  QuoteResponse,
  Schedule,
  Site,
} from "@wokka/contracts";
import { redirect } from "next/navigation";
import { ApiFailure, api, type Input } from "./api.server";

type ListJobsQueryInput = NonNullable<Input<"listJobs">["query"]>;

import { normalizeGhanaPhone } from "./format";
import { clearSession, saveSession, tokenForAction } from "./session.server";

/** Every action returns a result instead of throwing, so forms can show the message in place. */
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; fields?: Record<string, string> };

async function run<T>(fn: (token: string) => Promise<T>, needsAuth = true): Promise<Result<T>> {
  const token = needsAuth ? await tokenForAction() : "";
  if (needsAuth && !token)
    return {
      ok: false,
      code: "unauthorized",
      message: "Your session ended. Log in again to continue.",
    };
  try {
    return { ok: true, data: await fn(token ?? "") };
  } catch (e) {
    if (e instanceof ApiFailure) {
      const fields: Record<string, string> = {};
      if (Array.isArray(e.details)) {
        for (const d of e.details as { path?: unknown; message?: unknown }[]) {
          const key = Array.isArray(d.path) ? d.path.join(".") : String(d.path ?? "");
          if (key && typeof d.message === "string") fields[key] = d.message;
        }
      }
      return {
        ok: false,
        code: e.code,
        message: e.message,
        fields: Object.keys(fields).length ? fields : undefined,
      };
    }
    console.error(e);
    return {
      ok: false,
      code: "unexpected",
      message: "Something went wrong on our side. Please try again.",
    };
  }
}

/* ───────────── Login ───────────── */

export async function requestCode(
  rawPhone: string,
): Promise<Result<{ phone: string; retryAfterSeconds: number }>> {
  const phone = normalizeGhanaPhone(rawPhone);
  if (!phone)
    return {
      ok: false,
      code: "invalid_phone",
      message: "Enter a Ghana mobile number, like 024 123 4567.",
      fields: { phone: "Enter a Ghana mobile number, like 024 123 4567." },
    };
  const res = await run(async () => {
    const r = await api("requestOtp", { body: { phone } });
    return { phone, retryAfterSeconds: r.retryAfterSeconds };
  }, false);
  if (!res.ok && (res.code === "otp_failed" || res.code === "login_unavailable")) {
    const message =
      process.env.NODE_ENV === "production"
        ? "We can't send login codes right now. Please try again in a few minutes."
        : "Login codes can't be sent from this setup. Turn on demo mode on the API (DEMO_MODE) to log in with any number and code 123456.";
    return { ...res, message, fields: { phone: message } };
  }
  return res;
}

export async function verifyCode(phone: string, code: string): Promise<Result<true>> {
  return run(async () => {
    const session = await api("verifyOtp", { body: { phone, code } });
    await saveSession(session);
    return true as const;
  }, false);
}

export async function logOut() {
  await clearSession();
  redirect("/login");
}

/* ───────────── Onboarding ───────────── */

export async function setUpBusiness(input: {
  businessId?: string;
  businessName: string;
  fullName?: string;
  siteName: string;
  zoneId: string;
  addressText?: string;
  landmark?: string;
  accessNotes?: string;
}): Promise<Result<{ businessId: string }>> {
  return run(async (token) => {
    if (input.fullName?.trim())
      await api("updateMe", { body: { fullName: input.fullName.trim() } }, token);
    const business = input.businessId
      ? { id: input.businessId }
      : await api("createBusiness", { body: { name: input.businessName } }, token);
    await api(
      "createSite",
      {
        params: { businessId: business.id },
        body: {
          name: input.siteName,
          zoneId: input.zoneId,
          addressText: input.addressText || undefined,
          landmark: input.landmark || undefined,
          accessNotes: input.accessNotes || undefined,
        },
      },
      token,
    );
    return { businessId: business.id };
  });
}

/* ───────────── Booking ───────────── */

export async function loadCatalogue(zoneId: string): Promise<Result<CatalogueResponse>> {
  return run(() => api("catalogue", { query: { zoneId } }), false);
}

export async function getQuote(req: QuoteRequest): Promise<Result<QuoteResponse>> {
  return run((token) => api("quote", { body: req }, token));
}

export async function bookJob(body: CreateJobBody): Promise<Result<JobDetail>> {
  return run((token) => api("createJob", { body }, token));
}

export async function payForJob(
  jobId: string,
  rawPhone: string,
  network: MomoNetwork,
): Promise<Result<Payment>> {
  const phone = normalizeGhanaPhone(rawPhone);
  if (!phone)
    return {
      ok: false,
      code: "invalid_phone",
      message: "Enter the mobile money number to charge.",
      fields: { phone: "Enter the mobile money number to charge." },
    };
  return run((token) =>
    api("payJob", { params: { jobId }, body: { method: "mobile_money", phone, network } }, token),
  );
}

export async function checkPayment(paymentId: string): Promise<Result<Payment>> {
  return run((token) => api("getPayment", { params: { paymentId } }, token));
}

export async function sendPaymentCode(paymentId: string, otp: string): Promise<Result<Payment>> {
  return run((token) => api("submitPaymentOtp", { params: { paymentId }, body: { otp } }, token));
}

/* ───────────── Demo mode (local and preview only; the API refuses it in production) ───────────── */

export async function runDemoAction(
  jobId: string,
  action: DemoJobAction,
): Promise<Result<JobDetail>> {
  return run((token) => api("demoJobAction", { params: { jobId }, body: { action } }, token));
}

export async function loadSampleBusiness(): Promise<Result<{ businessId: string }>> {
  return run(async (token) => {
    const res = await api("demoSeed", {}, token);
    return { businessId: res.businessId };
  });
}

/* ───────────── A job ───────────── */

export async function loadJob(jobId: string): Promise<Result<JobDetail>> {
  return run((token) => api("getJob", { params: { jobId } }, token));
}

export async function cancelBooking(jobId: string, reason: string): Promise<Result<JobDetail>> {
  return run((token) => api("cancelJob", { params: { jobId }, body: { reason } }, token));
}

export async function confirmAndRate(
  jobId: string,
  rating: number,
  comment?: string,
): Promise<Result<JobDetail>> {
  return run((token) =>
    api(
      "confirmJob",
      { params: { jobId }, body: { rating, comment: comment || undefined } },
      token,
    ),
  );
}

export async function reportProblem(
  jobId: string,
  kind: Exclude<IncidentKind, "no_show">,
  description: string,
): Promise<Result<JobDetail>> {
  return run((token) =>
    api("reportIssue", { params: { jobId }, body: { kind, description } }, token),
  );
}

/* ───────────── Bookings ───────────── */

export async function loadJobs(query: ListJobsQueryInput): Promise<Result<ListJobsResponse>> {
  return run((token) => api("listJobs", { query }, token));
}

/* ───────────── Sites ───────────── */

export async function saveSite(
  businessId: string,
  siteId: string | null,
  body: CreateSiteBody,
): Promise<Result<Site>> {
  return run((token) =>
    siteId
      ? api("updateSite", { params: { siteId }, body }, token)
      : api("createSite", { params: { businessId }, body }, token),
  );
}

/* ───────────── Team and schedules ───────────── */

export async function inviteTeammate(
  businessId: string,
  rawPhone: string,
  role: "admin" | "member",
): Promise<Result<ListMembersResponse>> {
  const phone = normalizeGhanaPhone(rawPhone);
  if (!phone)
    return {
      ok: false,
      code: "invalid_phone",
      message: "Enter a Ghana mobile number.",
      fields: { phone: "Enter a Ghana mobile number, like 024 123 4567." },
    };
  return run((token) =>
    api("inviteMember", { params: { businessId }, body: { phone, role } }, token),
  );
}

export async function changeTeammate(
  businessId: string,
  memberId: string,
  change: { role: BusinessRole } | { remove: true },
): Promise<Result<ListMembersResponse>> {
  return run((token) =>
    "remove" in change
      ? api("removeMember", { params: { businessId, memberId } }, token)
      : api(
          "updateMember",
          { params: { businessId, memberId }, body: { role: change.role } },
          token,
        ),
  );
}

export async function createSchedule(
  businessId: string,
  body: CreateScheduleBody,
): Promise<Result<Schedule>> {
  return run((token) => api("createSchedule", { params: { businessId }, body }, token));
}

export async function changeSchedule(
  scheduleId: string,
  change: { status: "active" | "paused" } | { end: true },
): Promise<Result<Schedule>> {
  return run((token) =>
    "end" in change
      ? api("endSchedule", { params: { scheduleId } }, token)
      : api("updateSchedule", { params: { scheduleId }, body: { status: change.status } }, token),
  );
}
