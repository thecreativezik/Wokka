"use client";
import {
  type AuditEntityType,
  type AuditEntry,
  type ListAuditResponse,
  type ListStaffResponse,
  REASON_LABELS,
} from "@wokka/contracts";
import Link from "next/link";
import { useState } from "react";
import { call } from "@/lib/client";
import { ago, fullStamp, ghs, humanize } from "@/lib/format";
import { roleLabel } from "./shell";
import { Avatar } from "./ui";

const ENTITY_FILTERS = [
  ["", "Everything"],
  ["job", "Jobs"],
  ["setting", "Settings and switches"],
  ["staff", "Staff"],
] as const;

const ACTION_TEXT: Record<string, string> = {
  "job.assign": "Assigned a tasker",
  "job.reassign": "Reassigned",
  "job.standby": "Sent to standby",
  "job.cancel": "Cancelled a job",
  "job.refund": "Refunded",
  "job.adjust_price": "Changed a price",
  "job.note": "Added a note",
  "setting.update": "Changed a setting",
  "control.set": "Flipped a switch",
  "staff.add": "Added staff",
  "staff.update": "Changed staff",
};

function value(v: unknown) {
  if (v === null || v === undefined || v === "") return "none";
  if (typeof v === "object" && v && "amount" in v)
    return ghs(v as { amount: number; currency: "GHS" });
  if (Array.isArray(v)) return v.length ? `${v.length} selected` : "none";
  if (v === true) return "on";
  if (v === false) return "off";
  return String(v);
}

function Entry({ e }: { e: AuditEntry }) {
  return (
    <tr>
      <td className="aud-when" title={fullStamp(e.at)}>
        {ago(e.at)}
      </td>
      <td>
        <b>{e.actor?.name ?? "System"}</b>
        {e.actor?.role && <span className="muted"> · {roleLabel(e.actor.role)}</span>}
      </td>
      <td>
        <div className="aud-what">
          {ACTION_TEXT[e.action] ?? humanize(e.action)}
          {e.entityType === "job" && e.entityId ? (
            <Link href={`/jobs?job=${e.entityId}`} className="aud-link">
              Open job
            </Link>
          ) : null}
          {e.simulated && <span className="badge t-sim">Simulated</span>}
        </div>
        {e.changes.map((c) => (
          <div className="diff" key={c.field}>
            {c.label}: <s>{value(c.before)}</s> → {value(c.after)}
          </div>
        ))}
      </td>
      <td className="aud-why">
        {e.reason ? (
          <>
            {REASON_LABELS[e.reason.code] ?? humanize(e.reason.code)}
            {e.reason.note && <div className="muted">{e.reason.note}</div>}
          </>
        ) : (
          <span className="faint">—</span>
        )}
      </td>
    </tr>
  );
}

export function TeamView({
  staff,
  audit,
}: {
  staff: ListStaffResponse | null;
  audit: ListAuditResponse | null;
}) {
  const [entries, setEntries] = useState(audit?.items ?? []);
  const [cursor, setCursor] = useState(audit?.nextCursor ?? null);
  const [total, setTotal] = useState(audit?.total ?? 0);
  const [entity, setEntity] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const load = async (nextEntity: string, from: string | null) => {
    setLoading(true);
    try {
      const r = await call("opsAudit", {
        query: {
          limit: 50,
          ...(nextEntity
            ? { entityType: nextEntity as (typeof AuditEntityType.options)[number] }
            : {}),
          ...(from ? { cursor: from } : {}),
        },
      });
      setEntries((xs) => (from ? [...xs, ...r.items] : r.items));
      setCursor(r.nextCursor);
      setTotal(r.total);
    } finally {
      setLoading(false);
    }
  };

  if (!staff && !audit)
    return (
      <main className="pg">
        <div className="pg-head">
          <div>
            <h1>Team and audit log</h1>
            <p>Only super admins can see staff and the audit log.</p>
          </div>
        </div>
      </main>
    );

  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Team and audit log</h1>
          <p>
            Who has console access, and every change anyone has made: who, what, before, after and
            why.
          </p>
        </div>
      </div>
      {staff && (
        <section className="card" aria-label="Staff">
          <header>
            <h2>Staff</h2>
            <span className="aside">{staff.total} with access</span>
          </header>
          <table className="dt staff">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Status</th>
                <th>Phone</th>
                <th>Last seen</th>
              </tr>
            </thead>
            <tbody>
              {staff.items.map((m) => (
                <tr key={m.userId}>
                  <td>
                    <span className="who-cell">
                      <Avatar name={m.name} />
                      <b>{m.name ?? "No name yet"}</b>
                    </span>
                  </td>
                  <td>{roleLabel(m.role)}</td>
                  <td>
                    <span
                      className={`badge ${m.status === "active" ? "t-green" : m.status === "invited" ? "t-amber" : "t-gray"}`}
                    >
                      {m.status === "active"
                        ? "Active"
                        : m.status === "invited"
                          ? "Invited"
                          : "Suspended"}
                    </span>
                  </td>
                  <td className="num">{m.phone ?? "—"}</td>
                  <td className="muted">{m.lastSeenAt ? ago(m.lastSeenAt) : "Never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {audit && (
        <section className="card" aria-label="Audit log">
          <header>
            <h2>Audit log</h2>
            <span className="aside">{total} entries</span>
          </header>
          <div className="card-body aud-filters">
            <fieldset className="lg-chips">
              <legend className="sr">Show</legend>
              {ENTITY_FILTERS.map(([k, label]) => (
                <button
                  type="button"
                  key={k}
                  className="chip"
                  aria-pressed={entity === k}
                  onClick={() => {
                    setEntity(k);
                    load(k, null);
                  }}
                >
                  {label}
                </button>
              ))}
            </fieldset>
          </div>
          <table className="dt aud">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What changed</th>
                <th>Why</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <Entry key={e.id} e={e} />
              ))}
              {!entries.length && (
                <tr>
                  <td colSpan={4} className="empty">
                    <b>Nothing yet</b>Changes show here as soon as someone makes one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {cursor && (
            <div className="card-body more-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-disabled={loading}
                onClick={() => load(entity, cursor)}
              >
                {loading ? "Loading…" : "Show older entries"}
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
