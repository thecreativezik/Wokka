"use client";

import { DialogTrigger } from "@ui-sdk/react/dialog";

import { PopoverTrigger } from "@ui-sdk/react/popover";
import type { JobSummary, Site } from "@wokka/contracts";
import Link from "next/link";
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
import { useShell } from "../shell/shell";
import { Avatar, CheckIcon, ChevronLeft, ChevronRight, PlusIcon } from "../ui";

export type BoardData = {
  week: number;
  weekJobs: JobSummary[];
  needs: JobSummary[];
  live: JobSummary[];
  monthSpend: { amount: number };
  hasHistory: boolean;
};

const MIN_WEEK = -4;
const MAX_WEEK = 8;

export function Board(d: BoardData) {
  const { sites, today, user, jobPop, bookPop } = useShell();
  const start = addDays(today, d.week * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const byCell = new Map<string, JobSummary[]>();
  for (const j of d.weekJobs) {
    const key = `${j.site.id}|${localDate(j.scheduledStart)}`;
    byCell.set(key, [...(byCell.get(key) ?? []), j]);
  }
  const todayCount = d.weekJobs.filter(
    (j) => localDate(j.scheduledStart) === today && j.status !== "cancelled",
  ).length;
  const laterCount = d.weekJobs.filter(
    (j) => localDate(j.scheduledStart) > today && j.status !== "cancelled",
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
      aria-label={`${j.category.name} at ${j.site.name}, ${dayRel(localDate(j.scheduledStart), today)} ${timeRange(j)}, ${STATUS[j.status].label}`}
    >
      <p className="t">{wide ? `${j.category.name} · ${j.site.name}` : j.category.name}</p>
      <p className="w">{timeRange(j)}</p>
      <p className="p">
        {j.tasker ? (wide ? j.tasker.name : firstName(j.tasker.name)) : STATUS[j.status].label}
      </p>
    </PopoverTrigger>
  );

  return (
    <main className="shell-main">
      <div className="page-head">
        <div>
          <p className="eyebrow">{dayLong(today)}</p>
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
              Welcome to Wokka{user.fullName ? `, ${firstName(user.fullName)}` : ""}.{" "}
              {sites[0]?.name ?? "Your site"} is set up.
            </p>
            <p className="s">
              Pick a day on the board below, or use Book a visit. You see the fixed price before you
              pay, and a vetted tasker is assigned within minutes.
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
                  {j.site.name} · {dayRel(localDate(j.scheduledStart), today)}{" "}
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
              {rangeLabel(days[0] as string, days[6] as string)} · select a visit for details, or an
              empty day to book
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
              data-today={day === today || undefined}
              data-past={day < today || undefined}
            >
              {day === today ? "Today" : weekday(day)}
              <b>{dayOfMonth(day)}</b>
            </div>
          ))}
          {sites.map((s) => (
            <SiteRow
              key={s.id}
              site={s}
              days={days}
              today={today}
              byCell={byCell}
              jobTrigger={jobTrigger}
            />
          ))}
        </div>

        <div className="agenda">
          {days.map((day) => {
            const jobs = d.weekJobs.filter((j) => localDate(j.scheduledStart) === day);
            return (
              <div key={day} className="ag-day">
                <div className="ag-head">
                  <p data-today={day === today || undefined}>
                    {dayRel(day, today)}
                    {Math.abs(daysBetween(today, day)) <= 1 ? ` · ${dayShort(day)}` : ""}
                  </p>
                  {day >= today ? (
                    <DialogTrigger
                      controller={bookPop}
                      payload={{ date: day }}
                      className="btn btn-ghost btn-sm"
                      aria-label={`Book a visit ${dayShort(day)}`}
                    >
                      <PlusIcon size={14} />
                      Book
                    </DialogTrigger>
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
  );
}

function SiteRow({
  site,
  days,
  today,
  byCell,
  jobTrigger,
}: {
  site: Site;
  days: string[];
  today: string;
  byCell: Map<string, JobSummary[]>;
  jobTrigger: (j: JobSummary) => React.ReactNode;
}) {
  const { bookPop } = useShell();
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
              <DialogTrigger
                controller={bookPop}
                payload={{ siteId: site.id, date: day }}
                className="add"
                data-empty={jobs.length ? undefined : ""}
                aria-label={`Book ${site.name} on ${dayShort(day)}`}
              >
                <PlusIcon size={14} />
                Book
              </DialogTrigger>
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
