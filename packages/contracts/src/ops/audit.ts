import { z } from "zod";
import { IsoDateTime } from "../common";
import { FieldChange, OpsPageQuery, opsPage, StaffRef } from "./common";

export const AuditEntry = z.object({
  id: z.number().int(),
  at: IsoDateTime,
  actor: StaffRef.nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  changes: z.array(FieldChange),
  reason: z.object({ code: z.string(), note: z.string().nullable() }).nullable(),
  simulated: z.boolean(),
});
export type AuditEntry = z.infer<typeof AuditEntry>;

export const AuditEntityType = z.enum([
  "setting",
  "staff",
  "job",
  "tasker",
  "customer",
  "payment",
  "payout",
  "incident",
]);

/** GET /ops/audit — newest first. */
export const ListAuditQuery = OpsPageQuery.extend({
  entityType: AuditEntityType.optional(),
  entityId: z.string().optional(),
  actorId: z.uuid().optional(),
  action: z.string().optional(),
});
export type ListAuditQuery = z.infer<typeof ListAuditQuery>;

export const ListAuditResponse = opsPage(AuditEntry);
export type ListAuditResponse = z.infer<typeof ListAuditResponse>;
