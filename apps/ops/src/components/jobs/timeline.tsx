"use client";
import type { TimelineActor, TimelineItem } from "@wokka/contracts";
import { useState } from "react";
import { dayShort, fullStamp, ghs, humanize, isToday, time } from "@/lib/format";

const EVENT_TEXT: Record<string, string> = {
  quoted: "Booked and quoted",
  requested: "Requested",
  paid: "Paid",
  assigned: "Tasker assigned",
  in_progress: "Checked in, work started",
  completed: "Marked complete",
  confirmed: "Confirmed",
  disputed: "Disputed",
  cancelled: "Cancelled",
  paid_out: "Paid out",
};
/** Event reasons worth showing; routine ones ("dispatched") are noise. */
const NOTABLE = [
  "tasker no-show",
  "standby replacement",
  "auto-confirmed after 24 hours",
  "issue reported",
];

export function actorLabel(a: TimelineActor) {
  if (a.type === "system") return "Wokka, automatically";
  if (a.type === "staff") return a.name ? `${a.name} · staff` : "Staff";
  if (a.type === "agent") return "WhatsApp agent";
  if (a.type === "tasker") return a.name ? `${a.name} · tasker` : "Tasker";
  return a.name ?? "Customer";
}

type Row =
  | TimelineItem
  | (Extract<TimelineItem, { kind: "photo" }> & { urls: string[]; group: true });

/** Merge a burst of same-kind photos into one row, and drop "Paid" events that a payment row covers. */
function group(items: TimelineItem[]): Row[] {
  const out: Row[] = [];
  const paidAt = items
    .filter((t) => t.kind === "payment" && t.status === "succeeded")
    .map((t) => Date.parse(t.at));
  for (const t of items) {
    if (
      t.kind === "event" &&
      t.toStatus === "paid" &&
      paidAt.some((p) => Math.abs(p - Date.parse(t.at)) < 120_000)
    )
      continue;
    const prev = out.at(-1);
    if (
      t.kind === "photo" &&
      prev &&
      "group" in prev &&
      prev.photoKind === t.photoKind &&
      Math.abs(Date.parse(prev.at) - Date.parse(t.at)) < 15 * 60_000
    )
      prev.urls.push(t.thumbUrl || t.url);
    else if (t.kind === "photo") out.push({ ...t, urls: [t.thumbUrl || t.url], group: true });
    else out.push(t);
  }
  return out;
}

const FILTERS = {
  all: "All",
  status: "Status",
  money: "Money",
  photos: "Photos",
  staff: "Notes and staff",
} as const;
type Filter = keyof typeof FILTERS;
const matches = (f: Filter, t: Row) =>
  f === "all" ||
  (f === "status" && ["event", "checkin", "incident", "rating", "offer"].includes(t.kind)) ||
  (f === "money" && ["payment", "payout"].includes(t.kind)) ||
  (f === "photos" && t.kind === "photo") ||
  (f === "staff" && ["note", "audit"].includes(t.kind));

function show(v: unknown) {
  if (v === null || v === undefined || v === "") return "none";
  if (typeof v === "object" && v && "amount" in v)
    return ghs(v as { amount: number; currency: "GHS" });
  return String(v);
}

type Parts = { tone: string; head: React.ReactNode; extra?: React.ReactNode };
const parts = (tone: string, head: React.ReactNode, extra?: React.ReactNode): Parts => ({
  tone,
  head,
  extra,
});

/** Tone, the first line, and what goes under the actor line (photos, notes, details). */
function Body({ t }: { t: Row }): Parts {
  switch (t.kind) {
    case "event": {
      const reason =
        t.reason && NOTABLE.includes(t.reason) ? (
          <span className="muted"> · {t.reason}</span>
        ) : null;
      const tone =
        t.toStatus === "disputed"
          ? "bad"
          : t.toStatus === "confirmed"
            ? "ok"
            : t.toStatus === "cancelled"
              ? ""
              : "brand";
      return parts(
        tone,
        <>
          <b>{EVENT_TEXT[t.toStatus] ?? humanize(t.toStatus)}</b>
          {reason}
        </>,
      );
    }
    case "photo": {
      const urls = "group" in t ? t.urls : [t.thumbUrl];
      return parts(
        "",
        <b>
          {urls.length} {t.photoKind} photo{urls.length > 1 ? "s" : ""}
        </b>,
        <div className="pics">
          {urls.map((u) => (
            // biome-ignore lint/performance/noImgElement: signed storage URLs
            <img
              key={u}
              src={u}
              alt={t.photoKind === "before" ? "Before the clean" : "After the clean"}
              loading="lazy"
            />
          ))}
        </div>,
      );
    }
    case "checkin":
      return parts(
        "brand",
        <>
          <b>{t.checkinKind === "arrival" ? "Arrived on site" : "Left the site"}</b>
          <span className="muted"> · selfie and location</span>
        </>,
      );
    case "payment":
      return t.status === "failed"
        ? parts(
            "bad",
            <>
              <b>Payment failed</b>
              <span className="muted">
                {" "}
                · {ghs(t.amount)}
                {t.failureReason ? ` · ${t.failureReason}` : ""}
              </span>
            </>,
          )
        : parts(
            "ok",
            <>
              <b>Paid {ghs(t.amount)}</b>
              {t.method ? <span className="muted"> · {humanize(t.method)}</span> : null}
            </>,
          );
    case "payout":
      return parts(
        "",
        <b>
          Payout {t.status === "pending" ? "queued" : humanize(t.status)} · {ghs(t.amount)}
        </b>,
      );
    case "incident":
      return parts(
        "bad",
        <>
          <b>Issue: {humanize(t.incidentKind)}</b>
          <span className="muted"> · {humanize(t.status)}</span>
        </>,
        <>
          <div className="tl-text">{t.description}</div>
          {t.outcome && <div className="tl-text muted">{t.outcome}</div>}
        </>,
      );
    case "rating":
      return parts(
        "ok",
        <>
          <b className="stars" role="img" aria-label={`${t.score} out of 5`}>
            {"★".repeat(t.score)}
            {"☆".repeat(5 - t.score)}
          </b>
          {t.comment && <> “{t.comment}”</>}
        </>,
      );
    case "audit":
      return parts(
        "brand",
        <b>{humanize(t.action.replace(/^job\./, ""))}</b>,
        <>
          {t.changes.map((c) => (
            <div className="diff" key={c.field}>
              {c.label}:{" "}
              {c.before === null || c.before === undefined ? null : (
                <>
                  <s>{show(c.before)}</s> →{" "}
                </>
              )}
              {show(c.after)}
            </div>
          ))}
          {t.reason && (
            <div className="diff muted">
              Reason: {humanize(t.reason.code)}
              {t.reason.note ? ` · ${t.reason.note}` : ""}
            </div>
          )}
        </>,
      );
    case "note":
      return parts(
        "amber",
        <b>Staff note</b>,
        <div className="note">
          <small>Only staff see this</small>
          {t.body}
        </div>,
      );
    case "message":
      return parts(
        "",
        <>
          <b>{t.direction === "in" ? "WhatsApp in" : "WhatsApp out"}</b>
          {t.template && <span className="muted"> · template {t.template}</span>}
        </>,
        <div className="tl-text">{t.text}</div>,
      );
    case "offer":
      return parts(
        "",
        <>
          <b>Offer {t.offerStatus}</b>
          <span className="muted">
            {" "}
            · {t.taskerName}
            {t.declineReason ? ` · ${t.declineReason}` : ""}
          </span>
        </>,
      );
  }
}

export function Timeline({ items }: { items: TimelineItem[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const rows = group(items).filter((t) => matches(filter, t));
  const total = group(items).length;
  return (
    <section className="ip-sec" aria-label="Timeline">
      <h3>
        Timeline
        <span className="aside">
          {total} event{total === 1 ? "" : "s"}
        </span>
      </h3>
      <fieldset className="tlf">
        <legend className="sr">Show</legend>
        {(Object.keys(FILTERS) as Filter[]).map((k) => (
          <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {FILTERS[k]}
          </button>
        ))}
      </fieldset>
      <ol className="tl2">
        {rows.map((t) => {
          const { tone, head, extra } = Body({ t });
          return (
            <li key={t.id} className={tone}>
              <div className="t" title={fullStamp(t.at)}>
                {time(t.at)}
                <small>{isToday(t.at) ? "Today" : dayShort(t.at)}</small>
              </div>
              <span className="m">
                <i />
              </span>
              <div className="x">
                {head}
                <div className="who">{actorLabel(t.actor)}</div>
                {extra}
              </div>
            </li>
          );
        })}
        {!rows.length && (
          <li>
            <span />
            <span />
            <div className="x muted">Nothing here yet.</div>
          </li>
        )}
      </ol>
    </section>
  );
}
