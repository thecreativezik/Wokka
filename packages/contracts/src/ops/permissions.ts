import { z } from "zod";

// Mirrors public.staff_role / public.staff_status (packages/db keeps them in sync).
export const StaffRole = z.enum(["super_admin", "ops", "finance", "support", "read_only"]);
export type StaffRole = z.infer<typeof StaffRole>;

export const StaffStatus = z.enum(["invited", "active", "suspended"]);
export type StaffStatus = z.infer<typeof StaffStatus>;

/** What a staff member may do in the console. docs/ops-console-plan.md §2 is the source. */
export const Capability = z.enum([
  "view",
  "chat.reply",
  "dispatch",
  "incidents.decide",
  "money.refund",
  "money.payouts",
  "price.adjust",
  "credits.manage",
  "taskers.manage",
  "customers.flag",
  "settings.edit",
  "controls.dispatch",
  "controls.agent",
  "controls.payouts",
  "controls.signups",
  "staff.manage",
  "audit.view",
  "export",
  "pii.view",
]);
export type Capability = z.infer<typeof Capability>;

const ALL = Capability.options;

/** The role matrix. The API enforces it; the console reads it to explain disabled actions. */
export const ROLE_CAPABILITIES: Record<StaffRole, readonly Capability[]> = {
  super_admin: ALL,
  ops: [
    "view",
    "chat.reply",
    "dispatch",
    "incidents.decide",
    "price.adjust",
    "credits.manage",
    "taskers.manage",
    "customers.flag",
    "controls.dispatch",
    "controls.agent",
    "export",
  ],
  finance: [
    "view",
    "money.refund",
    "money.payouts",
    "price.adjust",
    "credits.manage",
    "settings.edit",
    "controls.payouts",
    "export",
    "pii.view",
  ],
  support: ["view", "chat.reply", "customers.flag"],
  read_only: ["view"],
};

export const can = (role: StaffRole, capability: Capability) =>
  ROLE_CAPABILITIES[role].includes(capability);
