"use client";

import {
  createPopoverController,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import type { BusinessSummary, JobSummary, Site } from "@wokka/contracts";
import Link from "next/link";
import { useState } from "react";
import { logOut } from "@/lib/actions";
import {
  addDays,
  dayLong,
  dayOfMonth,
  dayRel,
  dayShort,
  daysBetween,
  firstName,
  ghs,
  localDate,
  localTime,
  rangeLabel,
  weekday,
} from "@/lib/format";
import { STATUS, timeRange } from "@/lib/jobs";
import { Avatar, CheckIcon, ChevronLeft, ChevronRight, PlusIcon } from "../ui";
import { BookingPanel, type BookingPayload } from "./booking-panel";
import { JobPanel } from "./job-panel";

export type BoardData = {
  business: BusinessSummary;
  user: { fullName: string | null; phone: string | null; photoUrl: string | null };
  sites: Site[];
  week: number;
  today: string;
  weekJobs: JobSummary[];
  needs: JobSummary[];
  live: JobSummary[];
  monthSpend: { amount: number };
  hasHistory: boolean;
  testMode: boolean;
};

const MIN_WEEK = -4;
const MAX_WEEK = 8;

export function Board(d: BoardData) {
  const [jobPop] = useState(() => createPopoverController<string>());
  const [bookPop] = useState(() => createPopoverController<BookingPayload>());
  const start = addDays(d.today, d.week * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const byCell = new Map<string, JobSummary[]>();
  for (const j of d.weekJobs) {
    const key = `${j.site.id}|${localDate(j.scheduledStart)}`;
    byCell.set(key, [...(byCell.get(key) ?? []), j]);
  }
  const todayCount = d.weekJobs.filter(
    (j) => localDate(j.scheduledStart) === d.today && j.status !== "cancelled",
  ).length;
  const laterCount = d.weekJobs.filter(
    (j) => localDate(j.scheduledStart) > d.today && j.status !== "cancelled",
  ).length;
  const empty = !d.hasHistory;
  const title = empty
    ? "Let's book your first clean"
    : d.week === 0
      ? todayCount
        ? `${todayCount} visit${todayCount === 1 ? "" : "s"} today${laterCount ? `, ${laterCount} more this week` : ", nothing else this week"}`
        : laterCount
          ? `Nothing today, ${laterCount} visit${laterCount === 1 ? "" : "s"} later this week`
          : "Nothing booked this week"
      : `${d.weekJobs.filter((j) => j.status !== "cancelled").length} visits ${d.week < 0 ? "that week" : "booked that week"}`;

  const jobTrigger = (j: JobSummary, wide = false) => (
    <PopoverTrigger
      key={j.id}
      controller={jobPop}
      payload={j.id}
      className="job"
      data-tone={STATUS[j.status].tone}
      aria-label={`${j.category.name} at ${j.site.name}, ${dayRel(localDate(j.scheduledStart), d.today)} ${timeRange(j)}, ${STATUS[j.status].label}`}
    >
      <p className="t">{wide ? `${j.category.name} · ${j.site.name}` : j.category.name}</p>
      <p className="w">{timeRange(j)}</p>
      <p className="p">
        {j.tasker ? (wide ? j.tasker.name : firstName(j.tasker.name)) : STATUS[j.status].label}
      </p>
    </PopoverTrigger>
  );

  return (
    <>
      <header className="shell-nav">
        <span className="wordmark">Wokka</span>
        <div className="shell-biz">
          <b>{d.business.name}</b>
          <span>
            {d.sites.length} site{d.sites.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="shell-right">
          <PopoverTrigger
            controller={bookPop}
            payload={{}}
            className="btn btn-primary"
            aria-label="Book a visit"
          >
            <PlusIcon />
            <span className="book-label">Book a visit</span>
          </PopoverTrigger>
          <Popover presentation="auto">
            <PopoverTrigger className="me-trigger" aria-label="Your account">
              <Avatar name={d.user.fullName ?? d.user.phone} photoUrl={d.user.photoUrl} />
            </PopoverTrigger>
            <PopoverContent
              className="pop me-pop"
              side="bottom"
              align="end"
              sideOffset={8}
              collisionPadding={12}
            >
              <div className="pop-body" style={{ gap: 12 }}>
                <div>
                  <p className="font-extrabold">{d.user.fullName ?? "Your account"}</p>
                  <p className="text-xs text-ink-3">{d.user.phone}</p>
                </div>
                <form action={logOut}>
                  <button type="submit" className="btn btn-ghost w-full">
                    Log out
                  </button>
                </form>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      <main className="shell-main">
        <div className="page-head">
          <div>
            <p className="eyebrow">{dayLong(d.today)}</p>
            <h1>{title}</h1>
          </div>
          <div className="stats">
            {d.hasHistory ? (
              <span>
                {d.monthSpend.amount ? (
                  <>
                    <b>{ghs(d.monthSpend)}</b> spent this month
                  </>
                ) : (
                  "Nothing spent yet this month"
                )}
              </span>
            ) : (
              <span>No bookings yet</span>
            )}
          </div>
        </div>

        {empty ? (
          <section className="welcome surface" aria-label="Getting started">
            <div className="tx">
              <p className="t">
                Welcome to Wokka{d.user.fullName ? `, ${firstName(d.user.fullName)}` : ""}.{" "}
                {d.sites[0]?.name ?? "Your site"} is set up.
              </p>
              <p className="s">
                Pick a day on the board below, or use Book a visit. You see the fixed price before
                you pay, and a vetted tasker is assigned within minutes.
              </p>
            </div>
            <ol>
              <li data-state="done">
                <i>
                  <CheckIcon size={12} />
                </i>
                Add a site
              </li>
              <li data-state="now">
                <i>2</i>Book your first clean
              </li>
              <li>
                <i>3</i>Invite your team
              </li>
            </ol>
          </section>
        ) : null}

        {!empty ? (
          <section className="strip" aria-label="Today">
            {d.live.map((j) => (
              <div key={j.id} className="live-card surface">
                <Avatar name={j.tasker?.name} photoUrl={j.tasker?.photoUrl} />
                <div className="tx">
                  <p className="t">
                    <span className="badge t-live">
                      <span className="dot" />
                      Live
                    </span>
                    <span>
                      {firstName(j.tasker?.name) || "Your tasker"} at {j.site.name}
                    </span>
                  </p>
                  <p className="s">
                    {j.category.name} · {timeRange(j)}
                  </p>
                </div>
                <PopoverTrigger controller={jobPop} payload={j.id} className="btn btn-ghost btn-sm">
                  Details
                </PopoverTrigger>
              </div>
            ))}
            {d.needs.map((j) => (
              <PopoverTrigger key={j.id} controller={jobPop} payload={j.id} className="need">
                <span className="need-k">{j.status === "quoted" ? "Pay" : "Rate"}</span>
                <span className="tx">
                  <p className="t">
                    {j.status === "quoted"
                      ? `${j.category.name}, ${ghs(j.total)}`
                      : `${firstName(j.tasker?.name) || "Your tasker"} finished ${j.site.name}`}
                  </p>
                  <p className="s">
                    {j.site.name} · {dayRel(localDate(j.scheduledStart), d.today)}{" "}
                    {localTime(j.scheduledStart)}
                  </p>
                </span>
                <ChevronRight />
              </PopoverTrigger>
            ))}
            {!d.needs.length && !d.live.length ? (
              <div className="all-clear surface">
                <span className="ok-dot">
                  <CheckIcon size={14} />
                </span>
                <p>
                  <b>All caught up.</b> Nothing needs you right now.
                </p>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="board surface" data-empty={empty || undefined} aria-labelledby="week-h">
          <div className="board-head">
            <div>
              <h2 id="week-h">
                {d.week === 0
                  ? "This week"
                  : d.week === -1
                    ? "Last week"
                    : d.week === 1
                      ? "Next week"
                      : rangeLabel(days[0] as string, days[6] as string)}
              </h2>
              <p>
                {rangeLabel(days[0] as string, days[6] as string)} · select a visit for details, or
                an empty day to book
              </p>
            </div>
            <nav className="weeknav" aria-label="Change week">
              <WeekLink week={d.week - 1} disabled={d.week <= MIN_WEEK} label="Previous week">
                <ChevronLeft />
              </WeekLink>
              <WeekLink week={d.week + 1} disabled={d.week >= MAX_WEEK} label="Next week">
                <ChevronRight />
              </WeekLink>
              {d.week !== 0 ? (
                <Link href="?" scroll={false} className="btn btn-ghost btn-sm">
                  Today
                </Link>
              ) : null}
            </nav>
          </div>

          <div className="week-grid">
            <div className="grid-corner">Site</div>
            {days.map((day) => (
              <div
                key={day}
                className="grid-day"
                data-today={day === d.today || undefined}
                data-past={day < d.today || undefined}
              >
                {day === d.today ? "Today" : weekday(day)}
                <b>{dayOfMonth(day)}</b>
              </div>
            ))}
            {d.sites.map((s) => (
              <SiteRow
                key={s.id}
                site={s}
                days={days}
                today={d.today}
                byCell={byCell}
                jobTrigger={jobTrigger}
                bookPop={bookPop}
              />
            ))}
          </div>

          <div className="agenda">
            {days.map((day) => {
              const jobs = d.weekJobs.filter((j) => localDate(j.scheduledStart) === day);
              return (
                <div key={day} className="ag-day">
                  <div className="ag-head">
                    <p data-today={day === d.today || undefined}>
                      {dayRel(day, d.today)}
                      {Math.abs(daysBetween(d.today, day)) <= 1 ? ` · ${dayShort(day)}` : ""}
                    </p>
                    {day >= d.today ? (
                      <PopoverTrigger
                        controller={bookPop}
                        payload={{ date: day }}
                        className="btn btn-ghost btn-sm"
                        aria-label={`Book a visit ${dayShort(day)}`}
                      >
                        <PlusIcon size={14} />
                        Book
                      </PopoverTrigger>
                    ) : null}
                  </div>
                  <div className="ag-list">
                    {jobs.length ? (
                      jobs.map((j) => jobTrigger(j, true))
                    ) : (
                      <p className="ag-empty">Nothing booked</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <Popover controller={jobPop} presentation="auto">
        <PopoverContent<string>
          className="pop"
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={16}
        >
          {(state) =>
            state.payload ? (
              <JobPanel
                key={state.payload}
                jobId={state.payload}
                today={d.today}
                userPhone={d.user.phone}
                testMode={d.testMode}
                close={() => jobPop.close()}
              />
            ) : null
          }
        </PopoverContent>
      </Popover>
      <Popover controller={bookPop} presentation="auto">
        <PopoverContent<BookingPayload>
          className="pop"
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={16}
        >
          {(state) =>
            state.payload ? (
              <BookingPanel
                key={`${state.payload.siteId ?? ""}|${state.payload.date ?? ""}`}
                payload={state.payload}
                sites={d.sites}
                businessId={d.business.id}
                today={d.today}
                userPhone={d.user.phone}
                testMode={d.testMode}
                close={() => bookPop.close()}
              />
            ) : null
          }
        </PopoverContent>
      </Popover>
    </>
  );
}

function SiteRow({
  site,
  days,
  today,
  byCell,
  jobTrigger,
  bookPop,
}: {
  site: Site;
  days: string[];
  today: string;
  byCell: Map<string, JobSummary[]>;
  jobTrigger: (j: JobSummary) => React.ReactNode;
  bookPop: ReturnType<typeof createPopoverController<BookingPayload>>;
}) {
  return (
    <>
      <div className="grid-site">
        <p>{site.name}</p>
        <p className={site.zone ? "" : "pending"}>{site.zone?.name ?? "Zone pending"}</p>
      </div>
      {days.map((day) => {
        const jobs = (byCell.get(`${site.id}|${day}`) ?? []).sort((a, b) =>
          a.scheduledStart.localeCompare(b.scheduledStart),
        );
        const canBook = day >= today && !!site.zone;
        return (
          <div
            key={day}
            className="cell"
            data-today={day === today || undefined}
            data-past={day < today || undefined}
          >
            {jobs.map((j) => jobTrigger(j))}
            {canBook ? (
              <PopoverTrigger
                controller={bookPop}
                payload={{ siteId: site.id, date: day }}
                className="add"
                data-empty={jobs.length ? undefined : ""}
                aria-label={`Book ${site.name} on ${dayShort(day)}`}
              >
                <PlusIcon size={14} />
                Book
              </PopoverTrigger>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

function WeekLink({
  week,
  disabled,
  label,
  children,
}: {
  week: number;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled)
    return (
      <button type="button" className="icon-btn" disabled aria-label={label}>
        {children}
      </button>
    );
  return (
    <Link
      href={week === 0 ? "?" : `?week=${week}`}
      scroll={false}
      className="icon-btn"
      aria-label={label}
    >
      {children}
    </Link>
  );
}
