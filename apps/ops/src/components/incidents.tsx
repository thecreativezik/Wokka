"use client";
import { IncidentKind, type ListOpsIncidentsResponse } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ago, fullStamp, humanize, when } from "@/lib/format";
import { useList } from "@/lib/use-list";
import { Chips, More } from "./list-bits";

type Status = "open" | "resolved" | "all";
type Kind = "" | (typeof IncidentKind.options)[number];

function Clock({ due, status }: { due: string | null; status: string }) {
  if (!due || status === "resolved") return <span className="faint">—</span>;
  const hours = Math.round((Date.parse(due) - Date.now()) / 3_600_000);
  if (hours <= 0) return <span className="clock bad">Overdue</span>;
  return (
    <span className={`clock ${hours <= 12 ? "bad" : hours <= 24 ? "warn" : ""}`}>
      Decide in {hours} h
    </span>
  );
}

export function IncidentsView({ initial }: { initial: ListOpsIncidentsResponse }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("open");
  const [kind, setKind] = useState<Kind>("");
  const { data, loading, more } = useList(
    "opsIncidents",
    { status, limit: 50, ...(kind ? { kind } : {}) },
    initial,
  );
  const c = data.counts;
  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Incidents</h1>
          <p>
            No-shows, quality, damage and theft. Damage cases must be decided within 48 hours of the
            report; the nearest deadline is first.
          </p>
        </div>
      </div>
      <section className="card" aria-label="Incidents">
        <div className="card-body list-bar">
          <Chips<Status>
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              ["open", `Open ${c.open}`],
              ["resolved", `Resolved ${c.resolved}`],
              ["all", "All"],
            ]}
          />
          <Chips<Kind>
            label="Kind"
            value={kind}
            onChange={setKind}
            options={[
              ["", "Every kind"],
              ...IncidentKind.options.map(
                (k) => [k, humanize(k).replace(/^./, (x) => x.toUpperCase())] as [Kind, string],
              ),
            ]}
          />
          {c.damageDueSoon > 0 && (
            <span className="clock bad list-note-inline">
              {c.damageDueSoon} damage case{c.damageDueSoon > 1 ? "s" : ""} under 24 h
            </span>
          )}
        </div>
        <table className="dt clickable">
          <thead>
            <tr>
              <th>Case</th>
              <th>Job</th>
              <th>People</th>
              <th>Reported</th>
              <th>Clock</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((i) => (
              <tr
                key={i.id}
                onClick={() => router.push(`/jobs?job=${i.job.id}`)}
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && router.push(`/jobs?job=${i.job.id}`)}
              >
                <td className="case">
                  <span
                    className={`badge ${i.status === "resolved" ? "t-green" : i.kind === "damage" || i.kind === "theft" ? "t-red" : "t-amber"}`}
                  >
                    {humanize(i.kind)}
                  </span>
                  <span className="case-text">{i.description}</span>
                  {i.outcome && <span className="muted case-out">{i.outcome}</span>}
                </td>
                <td>
                  <b>{i.job.ref}</b>
                  <div className="muted">
                    {i.job.siteName} · {when(i.job.scheduledStart)}
                  </div>
                </td>
                <td>
                  {i.job.customerName ?? "—"}
                  <div className="muted">Tasker: {i.job.taskerName ?? "none"}</div>
                </td>
                <td title={fullStamp(i.createdAt)}>
                  {ago(i.createdAt)}
                  <div className="muted">by {i.reporter.name ?? i.reporter.type}</div>
                </td>
                <td>
                  <Clock due={i.decisionDueAt} status={i.status} />
                </td>
              </tr>
            ))}
            {!data.items.length && (
              <tr>
                <td colSpan={5} className="empty">
                  <b>{status === "open" ? "No open incidents" : "Nothing here"}</b>
                  {status === "open" ? "Every case is settled." : "Try another filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <More show={!!data.nextCursor} loading={loading} onMore={more} />
      </section>
    </main>
  );
}
