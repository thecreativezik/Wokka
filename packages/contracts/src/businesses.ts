import { z } from "zod";
import { Id, Phone } from "./common";
import { BusinessRole } from "./enums";

/** A business the user belongs to, with their role in it. */
export const BusinessSummary = z.object({
  id: Id,
  name: z.string(),
  role: BusinessRole,
});
export type BusinessSummary = z.infer<typeof BusinessSummary>;

/** POST /businesses — the caller becomes its owner. */
export const CreateBusinessBody = z.object({
  name: z.string().trim().min(1).max(120),
  phone: Phone.optional(),
});
export type CreateBusinessBody = z.infer<typeof CreateBusinessBody>;
