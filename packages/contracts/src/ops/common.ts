import { z } from "zod";
import { IsoDateTime } from "../common";
import { StaffRole } from "./permissions";

/**
 * Every console list: cursor pagination plus the total matching the filters, so tables can say
 * "1–25 of 312" and build pagers once.
 */
export const opsPage = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int().nonnegative(),
    nextCursor: z.string().nullable(),
  });

export const OpsPageQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** What the current staff member may do to this record now, and why not. */
export const Can = z.record(
  z.string(),
  z.object({ allowed: z.boolean(), reason: z.string().optional() }),
);
export type Can = z.infer<typeof Can>;

/** Every staff action carries a reason: a code from the action's list plus optional words. */
export const reasonOf = <T extends z.ZodEnum>(codes: T) =>
  z.object({ code: codes, note: z.string().trim().max(500).optional() });

/** Mutations return the updated record and the audit entry that recorded the change. */
export const mutationOf = <T extends z.ZodType>(item: T) =>
  z.object({ item, auditId: z.number().int() });

export const StaffRef = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  role: StaffRole.nullable(),
});
export type StaffRef = z.infer<typeof StaffRef>;

export const FieldChange = z.object({
  field: z.string(),
  label: z.string(),
  before: z.unknown(),
  after: z.unknown(),
});
export type FieldChange = z.infer<typeof FieldChange>;

export { IsoDateTime };
