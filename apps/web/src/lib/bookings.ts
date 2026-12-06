import type { JobStatus } from "@wokka/contracts";

/** The Bookings tab's filters, shared by the server page (to query) and the list (to page). */
export type View = "upcoming" | "needs" | "past" | "cancelled";

const UPCOMING: JobStatus[] = ["quoted", "paid", "assigned", "in_progress"];
const PAST: JobStatus[] = ["completed", "confirmed", "paid_out", "disputed"];

export const VIEWS: {
  key: View;
  label: string;
  empty: string;
  query: (businessId: string, now: string) => Record<string, unknown> & { businessId: string };
}[] = [
  {
    key: "upcoming",
    label: "Upcoming",
    empty: "Nothing booked yet. Use Book a visit to add one.",
    query: (businessId, now) => ({
      businessId,
      status: UPCOMING,
      from: now,
      order: "asc",
      limit: 25,
    }),
  },
  {
    key: "needs",
    label: "Needs you",
    empty: "Nothing needs you. Visits waiting for payment or your OK show up here.",
    query: (businessId) => ({
      businessId,
      status: ["quoted", "completed"],
      order: "asc",
      limit: 25,
    }),
  },
  {
    key: "past",
    label: "Past",
    empty: "No finished visits yet.",
    query: (businessId) => ({ businessId, status: PAST, order: "desc", limit: 25 }),
  },
  {
    key: "cancelled",
    label: "Cancelled",
    empty: "No cancelled visits.",
    query: (businessId) => ({ businessId, status: ["cancelled"], order: "desc", limit: 25 }),
  },
];
