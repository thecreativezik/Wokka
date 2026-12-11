import type { OpsOverview, OpsTasker } from "@wokka/contracts";
import { ghs } from "@/lib/format";

export function ReportsView({ week, taskers }: { week: OpsOverview; taskers: OpsTasker[] }) {
  const reliable = [...taskers]
    .filter((t) => t.completedJobs > 0)
    .sort((a, b) => b.completedJobs - a.completedJobs)
    .slice(0, 15);
  const fillRate = (z: OpsOverview["zones"][number]) =>
    z.jobs ? Math.round(((z.jobs - z.unassigned) / z.jobs) * 100) : null;
  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Reports</h1>
          <p>
            The last 7 days by zone, and how reliable each tasker has been. Cohorts, repeat rate and
            CSV export come with the reporting views.
          </p>
        </div>
      </div>
      <section className="card" aria-label="Zone economics">
        <header>
          <h2>Zones this week</h2>
          <span className="aside">
            {week.jobs.value} jobs · {ghs(week.gmv.value)} GMV · {ghs(week.take.value)} take
          </span>
        </header>
        <table className="dt">
          <thead>
            <tr>
              <th>Zone</th>
              <th className="r">Jobs</th>
              <th className="r">Filled</th>
              <th className="r">Waiting for a tasker</th>
              <th className="r">Active taskers</th>
              <th className="r">Jobs per tasker</th>
            </tr>
          </thead>
          <tbody>
            {week.zones.map((z) => {
              const fill = fillRate(z);
              return (
                <tr key={z.zone.code}>
                  <td>{z.zone.name}</td>
                  <td className="r">{z.jobs}</td>
                  <td className={`r ${fill !== null && fill < 80 ? "warn-text" : ""}`}>
                    {fill === null ? "—" : `${fill}%`}
                  </td>
                  <td className="r">{z.unassigned}</td>
                  <td className="r">{z.activeTaskers}</td>
                  <td className="r">
                    {z.activeTaskers ? (z.jobs / z.activeTaskers).toFixed(1) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="card" aria-label="Tasker reliability">
        <header>
          <h2>Tasker reliability</h2>
          <span className="aside">Active taskers, most jobs first</span>
        </header>
        <table className="dt">
          <thead>
            <tr>
              <th>Tasker</th>
              <th className="r">Jobs done</th>
              <th className="r">Rating</th>
              <th className="r">Incidents</th>
              <th className="r">Incident rate</th>
              <th className="r">Level</th>
            </tr>
          </thead>
          <tbody>
            {reliable.map((t) => {
              const rate = t.completedJobs ? Math.round((t.incidents / t.completedJobs) * 100) : 0;
              return (
                <tr key={t.id}>
                  <td>
                    <b>{t.name ?? "No name"}</b>
                    <div className="muted">{t.zones.join(", ")}</div>
                  </td>
                  <td className="r">{t.completedJobs}</td>
                  <td className="r">{t.rating ? `★ ${t.rating.toFixed(1)}` : "—"}</td>
                  <td className="r">{t.incidents}</td>
                  <td className={`r ${rate >= 10 ? "warn-text" : ""}`}>{rate}%</td>
                  <td className="r">{t.accessLevel}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}
