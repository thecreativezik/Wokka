"use client";
import type { OpsOverview } from "@wokka/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";
import { call } from "@/lib/client";
import { dayLabel, dayShort, ghs, time } from "@/lib/format";
import { StatusBadge } from "./ui";

const WHY: Record<OpsOverview["attention"][number]["why"], [string, string]> = {
  no_show_risk: ["Starts within 2 hours", "red"],
  needs_tasker: ["Needs a tasker", "amber"],
  disputed: ["Disputed", "red"],
  failed_payment: ["Payment failed", "amber"],
};

function Delta({
  value,
  previous,
  money = false,
}: {
  value: number;
  previous: number;
  money?: boolean;
}) {
  if (previous === 0 && value === 0) return <span className="kpi-delta">No change</span>;
  if (previous === 0) return <span className="kpi-delta">New this period</span>;
  const pct = Math.round(((value - previous) / previous) * 100);
  const word = pct === 0 ? "Same as" : pct > 0 ? `Up ${pct}% on` : `Down ${Math.abs(pct)}% on`;
  return (
    <span className={`kpi-delta ${pct > 0 ? "up" : pct < 0 ? "down" : ""}`}>
      {word} {money ? ghs({ amount: previous, currency: "GHS" }) : previous}
    </span>
  );
}

function Bars({ data }: { data: OpsOverview }) {
  const max = Math.max(1, ...data.series.map((s) => s.jobs));
  const [hot, setHot] = useState<number | null>(null);
  const label = (at: string) => (data.range === "today" ? time(at) : dayShort(at));
  const total = data.series.reduce((s, x) => s + x.jobs, 0);
  return (
    <figure
      className="bars"
      aria-label={`Jobs by ${data.range === "today" ? "hour" : "day"}: ${total} in total`}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: mouse-leave only clears the hover; each bar is a focusable button */}
      <div className="bars-plot" onMouseLeave={() => setHot(null)}>
        {[0.5, 1].map((g) => (
          <span key={g} className="bars-grid" style={{ bottom: `${g * 100}%` }}>
            <span>{Math.round(max * g)}</span>
          </span>
        ))}
        {data.series.map((s, i) => (
          <button
            type="button"
            key={s.at}
            className="bar-hit"
            aria-label={`${label(s.at)}: ${s.jobs} jobs, ${ghs(s.gmv)}`}
            onMouseEnter={() => setHot(i)}
            onFocus={() => setHot(i)}
            onBlur={() => setHot(null)}
          >
            <span
              className={`bar ${hot === i ? "hot" : ""}`}
              style={{ height: `${(s.jobs / max) * 100}%` }}
            />
          </button>
        ))}
        {hot !== null && data.series[hot] && (
          <span
            className="bars-tip"
            style={{ left: `${((hot + 0.5) / data.series.length) * 100}%` }}
            role="status"
          >
            <b>{label(data.series[hot].at)}</b>
            {data.series[hot].jobs} jobs · {ghs(data.series[hot].gmv)}
          </span>
        )}
      </div>
      <div className="bars-axis" aria-hidden="true">
        {data.series.map((s, i) => (
          <span key={s.at}>{data.range === "week" || i % 3 === 0 ? label(s.at) : ""}</span>
        ))}
      </div>
    </figure>
  );
}

export function OverviewView({ initial }: { initial: OpsOverview }) {
  const [data, setData] = useState(initial);
  const [range, setRange] = useState(initial.range);

  // Live: refresh every 15 s while visible, and when the range changes.
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      call("opsOverview", { query: { range } }).then(
        (d) => alive && setData(d),
        () => {},
      );
    };
    if (range !== data.range) load();
    const id = setInterval(load, 15_000);
    window.history.replaceState(null, "", range === "today" ? "/overview" : "/overview?range=week");
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [range, data.range]);

  const period = range === "today" ? "yesterday" : "the week before";
  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Overview</h1>
          <p>
            {range === "today" ? "Today" : "The last 7 days"} against {period}. Updates every 15
            seconds.
            {data.simulated ? " Demo data." : ""}
          </p>
        </div>
        <div className="acts">
          <fieldset className="lg-chips">
            <legend className="sr">Range</legend>
            {(["today", "week"] as const).map((r) => (
              <button
                type="button"
                key={r}
                className="chip"
                aria-pressed={range === r}
                onClick={() => setRange(r)}
              >
                {r === "today" ? "Today" : "This week"}
              </button>
            ))}
          </fieldset>
        </div>
      </div>

      <section className="kpis" aria-label="Key numbers">
        <div className="kpi">
          <span className="kpi-label">Jobs</span>
          <b className="kpi-value num">{data.jobs.value}</b>
          <Delta {...data.jobs} />
        </div>
        <div className="kpi">
          <span className="kpi-label">Completed</span>
          <b className="kpi-value num">{data.completed.value}</b>
          <Delta {...data.completed} />
        </div>
        <div className="kpi">
          <span className="kpi-label">GMV</span>
          <b className="kpi-value num">{ghs(data.gmv.value)}</b>
          <Delta value={data.gmv.value.amount} previous={data.gmv.previous.amount} money />
        </div>
        <div className="kpi">
          <span className="kpi-label">Wokka take</span>
          <b className="kpi-value num">{ghs(data.take.value)}</b>
          <Delta value={data.take.value.amount} previous={data.take.previous.amount} money />
        </div>
        <div className="kpi">
          <span className="kpi-label">Payouts owed</span>
          <b className="kpi-value num">{ghs(data.payoutsOwed)}</b>
          <span className="kpi-delta">Pending and failed</span>
        </div>
      </section>

      <div className="ov-grid">
        <section className="card" aria-label="Needs someone now">
          <header>
            <h2>Needs someone now</h2>
            <span className="aside">
              {data.noShowRisk} no-show risk · {data.needsTasker} need a tasker ·{" "}
              {data.openIncidents} open incidents
            </span>
          </header>
          {data.attention.length ? (
            <ul className="att-list">
              {data.attention.slice(0, 6).map((a) => (
                <li key={`${a.id}-${a.why}`}>
                  <Link href={`/jobs?job=${a.id}`} className="att">
                    <span className={`att-why ${WHY[a.why][1]}`}>{WHY[a.why][0]}</span>
                    <span className="att-main">
                      <b>
                        {a.ref} · {a.siteName}
                      </b>
                      <span className="muted">
                        {a.zone.name} · {dayLabel(a.scheduledStart)}
                      </span>
                    </span>
                    <span className="att-when num">{time(a.scheduledStart)}</span>
                  </Link>
                </li>
              ))}
              {data.attention.length > 6 && (
                <li>
                  <Link href="/jobs" className="att-more">
                    See all in Jobs
                  </Link>
                </li>
              )}
            </ul>
          ) : (
            <p className="empty">
              <b>Nothing waiting</b>No no-show risks, unassigned jobs or disputes right now.
            </p>
          )}
        </section>

        <section className="card" aria-label="Supply and demand by zone">
          <header>
            <h2>Supply and demand</h2>
            <span className="aside">{range === "today" ? "Today" : "This week"}, by zone</span>
          </header>
          <table className="dt">
            <thead>
              <tr>
                <th>Zone</th>
                <th className="r">Jobs</th>
                <th className="r">Unassigned</th>
                <th className="r">Active taskers</th>
              </tr>
            </thead>
            <tbody>
              {data.zones.map((z) => (
                <tr key={z.zone.code}>
                  <td>{z.zone.name}</td>
                  <td className="r">{z.jobs}</td>
                  <td className={`r ${z.unassigned ? "warn-text" : ""}`}>{z.unassigned}</td>
                  <td className={`r ${z.activeTaskers < 3 ? "warn-text" : ""}`}>
                    {z.activeTaskers}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className="card" aria-label="Jobs over time">
        <header>
          <h2>Jobs {range === "today" ? "by hour" : "by day"}</h2>
          <span className="aside">By scheduled start, cancellations left out</span>
        </header>
        <div className="card-body">
          <Bars data={data} />
        </div>
      </section>

      <section className="card" aria-label="By status">
        <header>
          <h2>Where jobs are</h2>
          <span className="aside">{range === "today" ? "Today" : "This week"}</span>
        </header>
        <div className="card-body status-row">
          {data.byStatus.map((s) => (
            <Link key={s.status} href="/jobs" className="status-pill">
              <StatusBadge status={s.status} />
              <b className="num">{s.count}</b>
            </Link>
          ))}
          {!data.byStatus.length && <span className="muted">No jobs in this range.</span>}
        </div>
      </section>
    </main>
  );
}
