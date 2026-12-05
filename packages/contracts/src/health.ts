import { z } from "zod";

/** GET /health */
export const HealthResponse = z.object({
  status: z.literal("ok"),
  service: z.literal("api"),
  time: z.iso.datetime(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;
