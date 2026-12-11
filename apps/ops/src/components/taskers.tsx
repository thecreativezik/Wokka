"use client";
import type { ListOpsTaskersResponse } from "@wokka/contracts";
import { useState } from "react";
import { ago, humanize } from "@/lib/format";
import { useList } from "@/lib/use-list";
import { Chips, More, SearchBox } from "./list-bits";
import { Avatar } from "./ui";

type Status = "all" | "pipeline" | "active" | "suspended" | "offboarded";
const TONE: Record<string, string> = {
  active: "t-green",
  applicant: "t-brand",
  vetting: "t-amber",
  suspended: "t-red",
  offboarded: "t-gray",
};

export function TaskersView({
  initial,
  initialQ,
}: {
  initial: ListOpsTaskersResponse;
  initialQ: string;
}) {
  const [status, setStatus] = useState<Status>("all");
  const [q, setQ] = useState(initialQ);
  const { data, loading, more } = useList(
    "opsTaskers",
    { status, limit: 50, ...(q.trim() ? { q: q.trim() } : {}) },
    initial,
  );
  const c = data.counts;
  const pipeline = (c.applicant ?? 0) + (c.vetting ?? 0);
  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Taskers</h1>
          <p>
            Everyone who cleans and launders for Wokka, and applicants moving through vetting.
            Vetting checks are simulated in demo mode.
          </p>
        </div>
      </div>
      <section className="card" aria-label="Taskers">
        <div className="card-body list-bar">
          <Chips<Status>
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              ["all", `All ${c.all ?? 0}`],
              ["pipeline", `Applicants ${pipeline}`],
              ["active", `Active ${c.active ?? 0}`],
              ["suspended", `Suspended ${c.suspended ?? 0}`],
              ["offboarded", "Offboarded"],
            ]}
          />
          <SearchBox value={q} onChange={setQ} placeholder="Search by name" />
        </div>
        <table className="dt">
          <thead>
            <tr>
              <th>Tasker</th>
              <th>Status</th>
              <th className="r hide-sm">Level</th>
              <th>Rating</th>
              <th className="r">Done</th>
              <th className="r hide-sm">Upcoming</th>
              <th className="r">Incidents</th>
              <th>Zones and skills</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((t) => (
              <tr key={t.id}>
                <td>
                  <span className="who-cell">
                    <Avatar name={t.name} url={t.photoUrl} />
                    <span>
                      <b>{t.name ?? "No name yet"}</b>
                      <div className="muted">
                        {t.agency ? `${t.agency} · ` : ""}
                        {t.phone ?? "no phone"} · joined {ago(t.joinedAt)}
                      </div>
                    </span>
                  </span>
                </td>
                <td>
                  <span className={`badge ${TONE[t.status] ?? "t-gray"}`}>
                    {humanize(t.status).replace(/^./, (x) => x.toUpperCase())}
                  </span>
                </td>
                <td className="r hide-sm">{t.accessLevel}</td>
                <td className="nowrap">
                  {t.rating ? (
                    <>
                      <span className="stars">★</span> {t.rating.toFixed(1)}{" "}
                      <span className="muted">· {t.ratingsCount}</span>
                    </>
                  ) : (
                    <span className="faint">No ratings</span>
                  )}
                </td>
                <td className="r">{t.completedJobs}</td>
                <td className="r hide-sm">{t.upcomingJobs}</td>
                <td className={`r ${t.incidents ? "warn-text" : ""}`}>{t.incidents}</td>
                <td className="tags">
                  {t.zones.join(", ") || <span className="faint">No zones</span>}
                  <div className="muted">{t.skills.join(", ") || "No skills yet"}</div>
                </td>
              </tr>
            ))}
            {!data.items.length && (
              <tr>
                <td colSpan={8} className="empty">
                  <b>No taskers match</b>Try another filter or clear the search.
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
