import { z } from "zod";

/**
 * GET /ops/counts — navigation badges, cheap enough to poll every 15 s. `null` means the area
 * isn't built yet (so the badge is hidden rather than showing a misleading 0).
 */
export const OpsCounts = z.object({
  handoversWaiting: z.number().int().nullable(),
  openIncidents: z.number().int(),
  damageNearDeadline: z.number().int(),
  failedPayouts: z.number().int(),
  pendingApplicants: z.number().int(),
  transcriptsToReview: z.number().int().nullable(),
  noShowRisk: z.number().int(),
});
export type OpsCounts = z.infer<typeof OpsCounts>;
