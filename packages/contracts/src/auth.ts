import { z } from "zod";
import { Id, IsoDateTime, Phone } from "./common";
import { AgencyRole, BusinessRole, TaskerStatus } from "./enums";

/** POST /auth/otp — send a one-time login code to this number on WhatsApp. */
export const RequestOtpBody = z.object({ phone: Phone });
export type RequestOtpBody = z.infer<typeof RequestOtpBody>;

export const RequestOtpResponse = z.object({
  sentVia: z.enum(["whatsapp", "sms"]),
  /** Seconds before another code can be requested. */
  retryAfterSeconds: z.number().int().nonnegative(),
});
export type RequestOtpResponse = z.infer<typeof RequestOtpResponse>;

/** POST /auth/verify — exchange the code for a session. */
export const VerifyOtpBody = z.object({
  phone: Phone,
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});
export type VerifyOtpBody = z.infer<typeof VerifyOtpBody>;

export const Session = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresAt: IsoDateTime,
});
export type Session = z.infer<typeof Session>;

/** POST /auth/refresh */
export const RefreshBody = z.object({ refreshToken: z.string() });
export type RefreshBody = z.infer<typeof RefreshBody>;

export const UserSummary = z.object({
  id: Id,
  phone: Phone.nullable(),
  fullName: z.string().nullable(),
  photoUrl: z.url().nullable(),
});
export type UserSummary = z.infer<typeof UserSummary>;

/**
 * GET /me — who is logged in and what they can reach. The web app routes on this:
 * isOps -> operations console, businesses -> business dashboard, agencies -> agency dashboard.
 */
export const MeResponse = z.object({
  user: UserSummary.extend({ isOps: z.boolean() }),
  businesses: z.array(z.object({ id: Id, name: z.string(), role: BusinessRole })),
  agencies: z.array(z.object({ id: Id, name: z.string(), role: AgencyRole })),
  tasker: z.object({ id: Id, status: TaskerStatus }).nullable(),
});
export type MeResponse = z.infer<typeof MeResponse>;

/** PATCH /me */
export const UpdateMeBody = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
});
export type UpdateMeBody = z.infer<typeof UpdateMeBody>;
