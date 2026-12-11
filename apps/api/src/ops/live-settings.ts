import { AUTO_CONFIRM_HOURS, BOOKING_RULES, QUOTE_TTL_MINUTES } from "@wokka/core";
import { HttpError } from "../errors";
import type { Deps } from "../store/types";

/** Settings the running app obeys, falling back to the code defaults if a row is missing. */
export async function liveSettings(deps: Pick<Deps, "ops">) {
  const v = await deps.ops.settingValues();
  const num = (key: string, fallback: number) =>
    typeof v[key] === "number" ? (v[key] as number) : fallback;
  return {
    booking: {
      minLeadMinutes: num("booking.min_lead_minutes", BOOKING_RULES.minLeadMinutes),
      maxDaysAhead: num("booking.max_days_ahead", BOOKING_RULES.maxDaysAhead),
      earliestStartHour: num("booking.earliest_start_hour", BOOKING_RULES.earliestStartHour),
      latestStartHour: num("booking.latest_start_hour", BOOKING_RULES.latestStartHour),
    },
    quoteHoldMinutes: num("quote.hold_minutes", QUOTE_TTL_MINUTES),
    autoConfirmHours: num("jobs.auto_confirm_hours", AUTO_CONFIRM_HOURS),
    dispatchPaused: v["switch.dispatch_paused"] === true,
    dispatchPausedZones: Array.isArray(v["switch.dispatch_paused_zones"])
      ? (v["switch.dispatch_paused_zones"] as string[])
      : [],
    signupsPaused: v["switch.signups_paused"] === true,
  };
}

/** Kill switch: refuse to assign or swap taskers while dispatch is paused (globally or in the zone). */
export async function assertDispatchOpen(deps: Pick<Deps, "ops">, zoneId: string | null) {
  const s = await liveSettings(deps);
  if (s.dispatchPaused)
    throw new HttpError(503, "dispatch_paused", "Dispatch is paused from the console.");
  if (zoneId && s.dispatchPausedZones.includes(zoneId)) {
    throw new HttpError(
      503,
      "dispatch_paused",
      "Dispatch is paused in this zone from the console.",
    );
  }
}
