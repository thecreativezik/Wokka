import { z } from "zod";
import { Code, Id, IsoDateTime, Money } from "./common";
import { QuoteItemInput } from "./quotes";

/** Local time in Accra (UTC+0), 24-hour "HH:mm". */
export const TimeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm, e.g. 09:30");
export const IsoDate = z.iso.date();

/**
 * When visits happen:
 * - weekly: on these weekdays (0 = Sunday ... 6 = Saturday) at `time`
 * - after_checkout: a visit after each guest checkout, read from the listing's iCal feed
 *   (Airbnb/Booking.com export URL); `time` is when the cleaner arrives on checkout day
 */
export const ScheduleRule = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("weekly"),
    days: z
      .array(z.number().int().min(0).max(6))
      .min(1)
      .refine((d) => new Set(d).size === d.length, "Each day once"),
    time: TimeOfDay,
  }),
  z.object({
    kind: z.literal("after_checkout"),
    calendarUrl: z.url().nullable(),
    time: TimeOfDay,
  }),
]);
export type ScheduleRule = z.infer<typeof ScheduleRule>;

export const ScheduleStatus = z.enum(["active", "paused", "ended"]);
export type ScheduleStatus = z.infer<typeof ScheduleStatus>;

/** per_visit: each visit is paid by mobile money like a one-off job. monthly_invoice: verified businesses only. */
export const SchedulePaymentMode = z.enum(["per_visit", "monthly_invoice"]);
export type SchedulePaymentMode = z.infer<typeof SchedulePaymentMode>;

export const Schedule = z.object({
  id: Id,
  businessId: Id,
  site: z.object({ id: Id, name: z.string() }),
  category: z.object({ code: Code, name: z.string() }),
  items: z.array(QuoteItemInput),
  rule: ScheduleRule,
  startsOn: IsoDate,
  endsOn: IsoDate.nullable(),
  status: ScheduleStatus,
  paymentMode: SchedulePaymentMode,
  /** Next visit the schedule will create, or null when paused/ended or none is due. */
  nextVisitAt: IsoDateTime.nullable(),
  /** Today's rate-card price for one visit, at the recurring commission rate. */
  pricePerVisit: Money,
  createdAt: IsoDateTime,
});
export type Schedule = z.infer<typeof Schedule>;

export const ListSchedulesResponse = z.object({ items: z.array(Schedule) });
export type ListSchedulesResponse = z.infer<typeof ListSchedulesResponse>;

/** POST /businesses/:businessId/schedules */
export const CreateScheduleBody = z.object({
  siteId: Id,
  categoryCode: Code,
  items: z.array(QuoteItemInput).min(1),
  rule: ScheduleRule,
  startsOn: IsoDate,
  endsOn: IsoDate.optional(),
  paymentMode: SchedulePaymentMode.default("per_visit"),
});
export type CreateScheduleBody = z.infer<typeof CreateScheduleBody>;

/** PATCH /schedules/:scheduleId — changes apply to visits not yet created. */
export const UpdateScheduleBody = z.object({
  items: z.array(QuoteItemInput).min(1).optional(),
  rule: ScheduleRule.optional(),
  status: ScheduleStatus.exclude(["ended"]).optional(),
  endsOn: IsoDate.nullable().optional(),
});
export type UpdateScheduleBody = z.infer<typeof UpdateScheduleBody>;
