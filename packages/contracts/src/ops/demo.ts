import { z } from "zod";

/**
 * POST /ops/demo/seed — demo mode only: build a whole demo marketplace (taskers, customers,
 * businesses, four weeks of jobs in every state, the scenarios from docs/demo-scenarios.md).
 * Runs once per database; a second call returns alreadySeeded: true.
 */
export const OpsDemoSeedResponse = z.object({
  alreadySeeded: z.boolean(),
  created: z.object({
    taskers: z.number().int(),
    customers: z.number().int(),
    businesses: z.number().int(),
    jobs: z.number().int(),
  }),
});
export type OpsDemoSeedResponse = z.infer<typeof OpsDemoSeedResponse>;
