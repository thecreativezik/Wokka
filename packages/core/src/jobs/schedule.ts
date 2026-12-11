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

export type BookingRules = {
  minLeadMinutes: number;
  maxDaysAhead: number;
  earliestStartHour: number;
  latestStartHour: number;
};

export function assertBookable(start: Date, now: Date, rules: BookingRules = BOOKING_RULES): void {
  const leadMinutes = (start.getTime() - now.getTime()) / 60_000;
  if (leadMinutes < rules.minLeadMinutes) {
    throw new DomainError(
      "too_soon",
      `Bookings need at least ${rules.minLeadMinutes / 60} hours' notice.`,
      { minLeadMinutes: rules.minLeadMinutes },
    );
  }
  if (leadMinutes > rules.maxDaysAhead * 24 * 60) {
    throw new DomainError(
      "too_far_ahead",
      `Bookings can be made up to ${rules.maxDaysAhead} days ahead.`,
      { maxDaysAhead: rules.maxDaysAhead },
    );
  }
  const hour = start.getUTCHours() + start.getUTCMinutes() / 60;
  if (hour < rules.earliestStartHour || hour > rules.latestStartHour) {
    throw new DomainError(
      "outside_hours",
      `Jobs start between ${rules.earliestStartHour}:00 and ${rules.latestStartHour}:00.`,
      {
        earliestStartHour: rules.earliestStartHour,
        latestStartHour: rules.latestStartHour,
      },
    );
  }
}
