/**
 * Formatting shared by server and client. Wokka runs in Accra, which is UTC+0 all year
 * (no daylight saving), so calendar dates and wall-clock times map directly onto UTC.
 */
export const TZ = "Africa/Accra";
export const OFFSET = "+00:00";

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WD_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
const MO = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;
const MO_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Calendar date in Accra, as YYYY-MM-DD. */
export const localDate = (iso: string | Date) =>
  dateFmt.format(typeof iso === "string" ? new Date(iso) : iso);
/** Wall-clock time in Accra, as HH:mm. */
export const localTime = (iso: string | Date) =>
  timeFmt.format(typeof iso === "string" ? new Date(iso) : iso);
export const todayLocal = (now = new Date()) => localDate(now);

const parts = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};
export const addDays = (date: string, n: number) => {
  const d = parts(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) =>
  Math.round((parts(b).getTime() - parts(a).getTime()) / 864e5);
export const weekday = (date: string) => WD[parts(date).getUTCDay()] as string;
export const dayOfMonth = (date: string) => parts(date).getUTCDate();
/** "Sun 6 Dec" */
export const dayShort = (date: string) => {
  const d = parts(date);
  return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}`;
};
/** "Sunday 6 December" */
export const dayLong = (date: string) => {
  const d = parts(date);
  return `${WD_LONG[d.getUTCDay()]} ${d.getUTCDate()} ${MO_LONG[d.getUTCMonth()]}`;
};
/** "Today", "Tomorrow", "Yesterday" or "Sun 6 Dec". */
export const dayRel = (date: string, today: string) => {
  const n = daysBetween(today, date);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return dayShort(date);
};
/** "today", "tomorrow" or "on Sun 6 Dec", for use mid-sentence. */
export const onDay = (date: string, today: string) => {
  const r = dayRel(date, today);
  return /^(Today|Tomorrow|Yesterday)$/.test(r) ? r.toLowerCase() : `on ${r}`;
};
/** ISO timestamp for a wall-clock time on a date in Accra. */
export const isoAt = (date: string, time: string) => `${date}T${time}:00${OFFSET}`;
/** Range label: "Sun 6 – Sat 12 Dec", or across months "Sun 29 Nov – Sat 5 Dec". */
export const rangeLabel = (from: string, to: string) => {
  const a = parts(from);
  const b = parts(to);
  const left =
    a.getUTCMonth() === b.getUTCMonth() ? `${WD[a.getUTCDay()]} ${a.getUTCDate()}` : dayShort(from);
  return `${left} – ${dayShort(to)}`;
};

/** "GHS 1,240" or "GHS 12.50". Amounts are integer pesewas. */
export const ghs = (m: { amount: number } | null | undefined) => {
  if (!m) return "Price pending";
  const v = m.amount / 100;
  return `GHS ${v.toLocaleString("en-US", { minimumFractionDigits: m.amount % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
};

export const firstName = (name: string | null | undefined) =>
  name ? (name.trim().split(/\s+/)[0] ?? name) : "";
export const initials = (name: string | null | undefined) =>
  (name ?? "?")
    .trim()
    .split(/\s+/)
    .map((p) => p[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** "in 21 hours", "in 40 minutes" */
export const inTime = (iso: string, now = new Date()) => {
  const mins = Math.max(0, Math.round((Date.parse(iso) - now.getTime()) / 60000));
  if (mins < 60) return `in ${mins} minute${mins === 1 ? "" : "s"}`;
  const h = Math.round(mins / 60);
  return `in ${h} hour${h === 1 ? "" : "s"}`;
};

/** Accepts 024 123 4567, 24 123 4567, 233241234567 or +233241234567; returns E.164 or null. */
export const normalizeGhanaPhone = (raw: string) => {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(digits)) return digits;
  const d = digits.replace(/^\+/, "");
  if (/^233\d{9}$/.test(d)) return `+${d}`;
  if (/^0\d{9}$/.test(d)) return `+233${d.slice(1)}`;
  if (/^\d{9}$/.test(d)) return `+233${d}`;
  return null;
};
/** "024 ••• 4567" */
export const maskPhone = (e164: string | null | undefined) => {
  if (!e164) return "";
  const local = e164.startsWith("+233") ? `0${e164.slice(4)}` : e164;
  return `${local.slice(0, 3)} ••• ${local.slice(-4)}`;
};

/** "024 999 0103" for a Ghana number, otherwise as given. */
export const formatPhone = (e164: string | null | undefined) => {
  if (!e164) return "";
  if (!e164.startsWith("+233") || e164.length !== 13) return e164;
  const local = `0${e164.slice(4)}`;
  return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
};
