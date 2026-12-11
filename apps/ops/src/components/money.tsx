import type { OpsMoney } from "@wokka/contracts";
import Link from "next/link";
import { ago, fullStamp, ghs, humanize } from "@/lib/format";

const PAY_TONE: Record<string, string> = {
  succeeded: "t-green",
  pending: "t-amber",
  failed: "t-red",
  refunded: "t-gray",
  partially_refunded: "t-gray",
};
const OUT_TONE: Record<string, string> = {
  paid: "t-green",
  pending: "t-amber",
  processing: "t-brand",
  failed: "t-red",
  reversed: "t-gray",
};
const signed = (p: number) => `${p < 0 ? "−" : ""}${ghs({ amount: Math.abs(p), currency: "GHS" })}`;
const cap = (s: string) => humanize(s).replace(/^./, (x) => x.toUpperCase());

function JobCell({ job }: { job: OpsMoney["recentPayments"][number]["job"] }) {
  if (!job) return <span className="faint">—</span>;
  return (
    <Link href={`/jobs?job=${job.id}`} className="job-link">
      <b>{job.ref}</b>
      <span className="muted"> · {job.siteName}</span>
    </Link>
  );
}

export function MoneyView({ data }: { data: OpsMoney }) {
  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Money</h1>
          <p>
            Collections, refunds and payouts, and the double-entry ledger behind them. Money only
            moves through audited actions.
            {data.simulated ? " Demo mode: nothing reaches Paystack." : ""}
          </p>
        </div>
      </div>
      <section className="kpis" aria-label="Totals">
        <div className="kpi">
          <span className="kpi-label">Collected</span>
          <b className="kpi-value num">{ghs(data.collected)}</b>
          <span className="kpi-delta">All time</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Refunded</span>
          <b className="kpi-value num">{ghs(data.refunded)}</b>
          <span className="kpi-delta">Back to customers</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Held for jobs</span>
          <b className="kpi-value num">{ghs(data.prepaymentsHeld)}</b>
          <span className="kpi-delta">Customer prepayments</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Commission earned</span>
          <b className="kpi-value num">{ghs(data.commissionEarned)}</b>
          <span className="kpi-delta">Confirmed jobs</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Payouts owed</span>
          <b className="kpi-value num">{ghs(data.payouts.pending.amount)}</b>
          <span className={`kpi-delta ${data.payouts.failed.count ? "down" : ""}`}>
            {data.payouts.pending.count} pending · {data.payouts.failed.count} failed
          </span>
        </div>
      </section>

      <div className="ov-grid">
        <section className="card" aria-label="Recent payments">
          <header>
            <h2>Payments</h2>
            <span className="aside">Latest {data.recentPayments.length}</span>
          </header>
          <table className="dt">
            <tbody>
              {data.recentPayments.map((p) => (
                <tr key={p.id}>
                  <td>
                    <JobCell job={p.job} />
                    <div className="muted">
                      {p.payer ?? "Customer"} · {p.method ? humanize(p.method) : "unknown method"}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${PAY_TONE[p.status] ?? "t-gray"}`}>
                      {cap(p.status)}
                    </span>
                  </td>
                  <td className="r">
                    <b>{ghs(p.amount)}</b>
                    <div className="muted" title={fullStamp(p.at)}>
                      {ago(p.at)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card" aria-label="Payouts">
          <header>
            <h2>Payouts</h2>
            <span className="aside">
              {data.payouts.paid.count} paid · {ghs(data.payouts.paid.amount)}
            </span>
          </header>
          <table className="dt">
            <tbody>
              {data.recentPayouts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.taskerName ?? "Tasker"}</b>
                    <div className="muted">
                      {cap(p.kind)} · <JobCell job={p.job} />
                    </div>
                    {p.failureReason && <div className="bad-text">{p.failureReason}</div>}
                  </td>
                  <td>
                    <span className={`badge ${OUT_TONE[p.status] ?? "t-gray"}`}>
                      {cap(p.status)}
                    </span>
                  </td>
                  <td className="r">
                    <b>{ghs(p.amount)}</b>
                    <div className="muted">{ago(p.at)}</div>
                  </td>
                </tr>
              ))}
              {!data.recentPayouts.length && (
                <tr>
                  <td className="empty">
                    <b>No payouts yet</b>They appear when jobs are confirmed.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>

      <div className="ov-grid">
        <section className="card" aria-label="Refunds">
          <header>
            <h2>Refunds</h2>
            <span className="aside">Latest {data.recentRefunds.length}</span>
          </header>
          <table className="dt">
            <tbody>
              {data.recentRefunds.map((r) => (
                <tr key={r.id}>
                  <td>
                    <JobCell job={r.job} />
                    <div className="muted">
                      {cap(r.reason)} ·{" "}
                      {r.fromTasker.amount
                        ? `${ghs(r.fromTasker)} from the tasker`
                        : "all from commission"}
                      {r.simulated ? " · simulated" : ""}
                    </div>
                  </td>
                  <td className="r">
                    <b>{ghs(r.amount)}</b>
                    <div className="muted">{ago(r.at)}</div>
                  </td>
                </tr>
              ))}
              {!data.recentRefunds.length && (
                <tr>
                  <td className="empty">
                    <b>No refunds</b>Refunds made from a job show here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
        <section className="card" aria-label="Ledger">
          <header>
            <h2>Ledger balances</h2>
            <span className="aside">
              Debits positive · nets to{" "}
              {signed(data.ledger.reduce((s, a) => s + a.balancePesewas, 0))}
            </span>
          </header>
          <table className="dt">
            <thead>
              <tr>
                <th>Account</th>
                <th>Kind</th>
                <th className="r">Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.ledger.map((a) => (
                <tr key={a.code}>
                  <td>{a.name}</td>
                  <td className="muted">{cap(a.kind)}</td>
                  <td className="r num">{signed(a.balancePesewas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
