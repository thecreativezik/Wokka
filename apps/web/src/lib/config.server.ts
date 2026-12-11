import "server-only";
import type { AppConfig } from "@wokka/contracts";
import { cache } from "react";
import { api } from "./api.server";

/** Today's defaults, used only if the API can't be reached. The API still enforces the real rules. */
const FALLBACK_BOOKING: AppConfig["booking"] = {
  minLeadMinutes: 120,
  maxDaysAhead: 60,
  earliestStartHour: 7,
  latestStartHour: 18,
  quoteHoldMinutes: 60,
};

/** Public app settings from the API: the live booking rules and whether demo mode is on. Fails closed. */
export const loadConfig = cache(async (): Promise<AppConfig> => {
  try {
    return await api("config");
  } catch {
    return { booking: FALLBACK_BOOKING, demoMode: false, demo: null };
  }
});
