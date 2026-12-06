import { DomainError } from "../errors";

/**
 * Booking window. PLACEHOLDER values pending ops input: how much notice dispatch needs and how
 * far ahead the rate card is honoured.
 */
export const BOOKING_RULES = {
  minLeadMinutes: 120,
  maxDaysAhead: 60,
  /** Accra local time. Ghana is UTC+0 with no daylight saving. */
  earliestStartHour: 7,
  latestStartHour: 18,
} as const;

export function assertBookable(start: Date, now: Date): void {
  const leadMinutes = (start.getTime() - now.getTime()) / 60_000;
  if (leadMinutes < BOOKING_RULES.minLeadMinutes) {
    throw new DomainError(
      "too_soon",
      `Bookings need at least ${BOOKING_RULES.minLeadMinutes / 60} hours' notice.`,
      { minLeadMinutes: BOOKING_RULES.minLeadMinutes },
    );
  }
  if (leadMinutes > BOOKING_RULES.maxDaysAhead * 24 * 60) {
    throw new DomainError(
      "too_far_ahead",
      `Bookings can be made up to ${BOOKING_RULES.maxDaysAhead} days ahead.`,
      { maxDaysAhead: BOOKING_RULES.maxDaysAhead },
    );
  }
  const hour = start.getUTCHours() + start.getUTCMinutes() / 60;
  if (hour < BOOKING_RULES.earliestStartHour || hour > BOOKING_RULES.latestStartHour) {
    throw new DomainError(
      "outside_hours",
      `Jobs start between ${BOOKING_RULES.earliestStartHour}:00 and ${BOOKING_RULES.latestStartHour}:00.`,
      {
        earliestStartHour: BOOKING_RULES.earliestStartHour,
        latestStartHour: BOOKING_RULES.latestStartHour,
      },
    );
  }
}
