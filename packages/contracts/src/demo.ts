import { z } from "zod";
import { Id, Phone } from "./common";

/**
 * GET /config — public facts the web app needs at startup: the live booking rules, and `demo`,
 * which is non-null only when the API
 * runs in demo mode (local development; impossible in production).
 */
export const AppConfig = z.object({
  /**
   * The booking rules ops currently set (console settings). The time picker should follow these;
   * the API still enforces them (too_soon, too_far_ahead, outside_hours).
   */
  booking: z.object({
    minLeadMinutes: z.number().int().nonnegative(),
    maxDaysAhead: z.number().int().positive(),
    /** Accra local hours (UTC+0). */
    earliestStartHour: z.number().int().min(0).max(23),
    latestStartHour: z.number().int().min(0).max(23),
    quoteHoldMinutes: z.number().int().positive(),
  }),
  demoMode: z.boolean(),
  demo: z
    .object({
      /** Any Ghana number logs in with this code. Nothing is sent. */
      otpCode: z.string(),
      /** A pending demo payment succeeds this long after it starts. */
      approvePaymentAfterSeconds: z.number().int().positive(),
      /** Paying from this number fails, to exercise the failure path. */
      failingPaymentPhone: Phone,
      /** Telecel payments ask for an OTP first; this code is accepted. */
      paymentOtpCode: z.string(),
    })
    .nullable(),
});
export type AppConfig = z.infer<typeof AppConfig>;

/**
 * Demo-only actions that stand in for ops and taskers so a job can be walked through its whole
 * life on one screen. Each maps to the real lifecycle step:
 * - assign: paid -> assigned to the demo tasker (with the commission split)
 * - no_show: assigned -> standby tasker takes over; adds a resolved no_show incident
 * - check_in: assigned -> in_progress, with arrival time and before photos
 * - complete: in_progress -> completed, with after photos (auto-confirm clock starts)
 * - auto_confirm: completed -> confirmed as if the 24 hours had passed (no rating)
 */
export const DemoJobAction = z.enum(["assign", "no_show", "check_in", "complete", "auto_confirm"]);
export type DemoJobAction = z.infer<typeof DemoJobAction>;

/** POST /demo/jobs/:jobId/actions */
export const DemoJobActionBody = z.object({ action: DemoJobAction });
export type DemoJobActionBody = z.infer<typeof DemoJobActionBody>;

/**
 * POST /demo/seed — gives the caller a demo business (they become owner) with sites and a week
 * of jobs in mixed states. Safe to call again: each call adds another demo business.
 */
export const DemoSeedResponse = z.object({
  businessId: Id,
  siteIds: z.array(Id),
  jobIds: z.array(Id),
});
export type DemoSeedResponse = z.infer<typeof DemoSeedResponse>;
