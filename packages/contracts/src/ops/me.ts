import { z } from "zod";
import { IsoDateTime, Phone } from "../common";
import { Capability, StaffRole, StaffStatus } from "./permissions";

/**
 * GET /ops/me — the signed-in staff member. Works before the second factor so the console can
 * show the 2FA step; every other /ops route needs twoFactor.verified.
 */
export const OpsMe = z.object({
  user: z.object({ id: z.uuid(), name: z.string().nullable(), phone: Phone.nullable() }),
  role: StaffRole,
  capabilities: z.array(Capability),
  twoFactor: z.object({
    verified: z.boolean(),
    /** demo: fixed code in demo mode. totp: authenticator app (production). */
    method: z.enum(["demo", "totp"]),
  }),
  demoMode: z.boolean(),
});
export type OpsMe = z.infer<typeof OpsMe>;

/** POST /ops/auth/2fa — demo mode: the fixed demo code. Production uses Supabase TOTP (aal2). */
export const OpsTwoFactorBody = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});
export type OpsTwoFactorBody = z.infer<typeof OpsTwoFactorBody>;

/**
 * POST /ops/demo/join — demo mode only: make the caller a staff member with this role, or switch
 * role, so every role in the matrix can be tried. Not available in production.
 */
export const OpsDemoJoinBody = z.object({ role: StaffRole });
export type OpsDemoJoinBody = z.infer<typeof OpsDemoJoinBody>;

/** GET /ops/staff — everyone with console access, for Team and audit. */
export const OpsStaffMember = z.object({
  userId: z.uuid(),
  name: z.string().nullable(),
  /** Masked unless the role may see personal data. */
  phone: z.string().nullable(),
  role: StaffRole,
  status: StaffStatus,
  lastSeenAt: IsoDateTime.nullable(),
  joinedAt: IsoDateTime,
});
export type OpsStaffMember = z.infer<typeof OpsStaffMember>;

export const ListStaffResponse = z.object({
  items: z.array(OpsStaffMember),
  total: z.number().int(),
});
export type ListStaffResponse = z.infer<typeof ListStaffResponse>;
