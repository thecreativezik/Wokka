"use client";

import { PopoverTrigger } from "@ui-sdk/react/popover";
import type { ListJobsResponse } from "@wokka/contracts";
import Link from "next/link";
import { useState } from "react";
import { loadJobs } from "@/lib/actions";
import { VIEWS, type View } from "@/lib/bookings";
import { dayRel, dayShort, ghs, localDate } from "@/lib/format";
import { timeRange } from "@/lib/jobs";
import { useShell } from "../shell/shell";
import { Avatar, Spinner, StatusBadge } from "../ui";

/** Every visit for the business, in one list, with the same details popover as the board. */
export function BookingsView({ view, first }: { view: View; first: ListJobsResponse }) {
  const { business, today, jobPop } = useShell();
  const [items, setItems] = useState(first.items);
  const [cursor, setCursor] = useState(first.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const def = VIEWS.find((v) => v.key === view) ?? VIEWS[0];

  async function more() {
    if (!cursor || !def) return;
    setLoading(true);
    const res = await loadJobs({ ...def.query(business.id, new Date().toISOString()), cursor });
    setLoading(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setItems((cur) => [...cur, ...res.data.items]);
    setCursor(res.data.nextCursor);
  }

  return (
    <main className="shell-main">
      <div className="page-head">
        <div>
          <p className="eyebrow">{business.name}</p>
          <h1>Bookings</h1>
        </div>
      </div>
      <nav className="subtabs" aria-label="Filter bookings">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={v.key === "upcoming" ? "?" : `?view=${v.key}`}
            scroll={false}
            aria-current={v.key === view ? "page" : undefined}
          >
            {v.label}
          </Link>
        ))}
      </nav>
      <section className="surface list" aria-label={`${def?.label} bookings`}>
        {items.length ? (
          items.map((j) => {
            const date = localDate(j.scheduledStart);
            return (
              <PopoverTrigger
                key={j.id}
                controller={jobPop}
                payload={j.id}
                className="list-row booking-row"
              >
                <span className="when">
                  <b>{dayRel(date, today)}</b>
                  <span>
                    {dayRel(date, today) === dayShort(date)
                      ? timeRange(j)
                      : `${dayShort(date)} · ${timeRange(j)}`}
                  </span>
                </span>
                <span className="what">
                  <b>{j.category.name}</b>
                  <span>
                    {j.site.name} · Ref {j.ref}
                  </span>
                </span>
                <span className="who">
                  {j.tasker ? (
                    <>
                      <Avatar name={j.tasker.name} photoUrl={j.tasker.photoUrl} />
                      <span>{j.tasker.name}</span>
                    </>
                  ) : (
                    <span className="muted">No tasker yet</span>
                  )}
                </span>
                <span className="status">
                  <StatusBadge job={j} />
                </span>
                <span className="amount">{ghs(j.total)}</span>
              </PopoverTrigger>
            );
          })
        ) : (
          <p className="list-empty">{def?.empty}</p>
        )}
      </section>
      {error ? (
        <p className="field-error mt-3" role="alert">
          {error}
        </p>
      ) : null}
      {cursor ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={more}
            disabled={loading}
            data-pending={loading || undefined}
          >
            {loading ? <Spinner dark /> : null}
            Show more
          </button>
        </div>
      ) : null}
    </main>
  );
}
