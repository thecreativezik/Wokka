"use client";

import { PopoverTrigger } from "@ui-sdk/react/popover";
import type { InvoiceDetail, InvoiceStatus } from "@wokka/contracts";
import { dayShort, ghs, localDate } from "@/lib/format";
import { useShell } from "../shell/shell";
import { ChevronDown } from "../ui";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const STATUS: Record<InvoiceStatus, { label: string; tone: string }> = {
  open: { label: "Month to date", tone: "t-gray" },
  issued: { label: "Due", tone: "t-amber" },
  paid: { label: "Paid", tone: "t-green" },
  overdue: { label: "Overdue", tone: "t-red" },
};

/** Monthly statements of the business's visits. Each visit opens its itemised details. */
export function InvoicesView({ invoices }: { invoices: InvoiceDetail[] }) {
  const { business, jobPop } = useShell();
  return (
    <main className="shell-main">
      <div className="page-head">
        <div>
          <p className="eyebrow">{business.name}</p>
          <h1>Invoices and receipts</h1>
        </div>
      </div>
      <p className="note top">
        You pay each visit by mobile money when you book, so every month's statement is already
        paid. Monthly invoicing on account comes later for verified businesses.
      </p>
      {invoices.length ? (
        <div className="flex flex-col gap-3">
          {invoices.map((inv, i) => {
            const [yy, mm] = inv.periodStart.split("-").map(Number) as [number, number];
            const st = STATUS[inv.status];
            return (
              <details key={inv.id} className="surface statement" open={i === 0}>
                <summary>
                  <span className="what">
                    <b>
                      {MONTHS[mm - 1]} {yy}
                    </b>
                    <span>
                      {inv.number} · {inv.jobCount} visit{inv.jobCount === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className={`badge ${st.tone}`}>{st.label}</span>
                  <span className="amount">{ghs(inv.total)}</span>
                  <ChevronDown />
                </summary>
                <div className="statement-lines">
                  {inv.lines.map((l) => (
                    <PopoverTrigger
                      key={l.jobId}
                      controller={jobPop}
                      payload={l.jobId}
                      className="list-row line-row"
                    >
                      <span className="when">
                        <b>{dayShort(localDate(l.date))}</b>
                        <span>Ref {l.ref}</span>
                      </span>
                      <span className="what">
                        <b>{l.category.name}</b>
                        <span>{l.site.name}</span>
                      </span>
                      <span className="amount">{ghs(l.total)}</span>
                    </PopoverTrigger>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      ) : (
        <section className="surface list">
          <p className="list-empty">
            No paid visits yet. Statements appear here as soon as you pay for a booking.
          </p>
        </section>
      )}
    </main>
  );
}
