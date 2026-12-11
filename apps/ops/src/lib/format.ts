import type { JobStatus, Money } from "@wokka/contracts";

/** Every time in the console is shown in Accra time (UTC+0, no daylight saving). */
export const TZ = "Africa/Accra";

export const ghs = (m: Money | null | undefined) =>
  m
    ? `GHS ${(m.amount / 100).toLocaleString("en-GH", {
        minimumFractionDigits: m.amount % 100 ? 2 : 0,
        maximumFractionDigits: 2,
      })}`
    : "—";

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
export const dayLong = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: TZ,
  });
export const dayShort = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TZ });
export const fullStamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" });

const todayKey = () => dayKey(new Date().toISOString());
export const isToday = (iso: string) => dayKey(iso) === todayKey();

export function dayLabel(iso: string) {
  const diff = Math.round((Date.parse(dayKey(iso)) - Date.parse(todayKey())) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return dayLong(iso);
}
export const when = (iso: string) => `${dayLabel(iso)}, ${time(iso)}`;

export function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export function duration(fromIso: string, toIso: string) {
  const m = Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
}

export const initials = (name: string | null | undefined) =>
  (name || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** Status wording and tone. "paid" reads as what ops must do next: find a tasker. */
export const STATUS: Record<JobStatus, [string, "gray" | "amber" | "brand" | "green" | "red"]> = {
  requested: ["Requested", "gray"],
  quoted: ["Unpaid quote", "gray"],
  paid: ["Needs tasker", "amber"],
  assigned: ["Assigned", "brand"],
  in_progress: ["In progress", "brand"],
  completed: ["Awaiting confirmation", "amber"],
  confirmed: ["Confirmed", "green"],
  paid_out: ["Paid out", "green"],
  disputed: ["Disputed", "red"],
  cancelled: ["Cancelled", "gray"],
};

export const humanize = (code: string) => code.replace(/[_.]/g, " ");
