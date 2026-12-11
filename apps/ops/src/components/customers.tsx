"use client";
import type { ListOpsCustomersResponse } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ghs, when } from "@/lib/format";
import { useList } from "@/lib/use-list";
import { Chips, More, SearchBox } from "./list-bits";

type Kind = "all" | "business" | "person";

export function CustomersView({
  initial,
  initialQ,
}: {
  initial: ListOpsCustomersResponse;
  initialQ: string;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState(initialQ);
  const { data, loading, more } = useList(
    "opsCustomers",
    { kind, limit: 50, ...(q.trim() ? { q: q.trim() } : {}) },
    initial,
  );
  return (
    <main className="pg">
      <div className="pg-head">
        <div>
          <h1>Customers</h1>
          <p>
            Businesses and individual customers, most recently booked first. Open one to see its
            jobs.
          </p>
        </div>
      </div>
      <section className="card" aria-label="Customers">
        <div className="card-body list-bar">
          <Chips<Kind>
            label="Kind"
            value={kind}
            onChange={setKind}
            options={[
              ["all", `All`],
              ["business", "Businesses"],
              ["person", "People"],
            ]}
          />
          <SearchBox value={q} onChange={setQ} placeholder="Search by name" />
        </div>
        <table className="dt clickable">
          <thead>
            <tr>
              <th>Customer</th>
              <th className="r">Sites</th>
              <th className="r">Jobs</th>
              <th className="r">Spent</th>
              <th>Last job</th>
              <th className="r">Open issues</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((cu) => {
              const go = () => router.push(`/jobs?q=${encodeURIComponent(cu.name ?? "")}`);
              return (
                <tr
                  key={cu.id}
                  onClick={go}
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && go()}
                >
                  <td>
                    <b>{cu.name ?? "No name"}</b>
                    <div className="muted">
                      {cu.kind === "business"
                        ? `Business · ${cu.contactName ?? "no contact"}`
                        : "Person"}{" "}
                      · {cu.phone ?? "no phone"}
                    </div>
                  </td>
                  <td className="r">{cu.sites}</td>
                  <td className="r">{cu.jobs}</td>
                  <td className="r">{ghs(cu.spent)}</td>
                  <td>{cu.lastJobAt ? when(cu.lastJobAt) : "—"}</td>
                  <td className={`r ${cu.openIssues ? "warn-text" : ""}`}>{cu.openIssues}</td>
                </tr>
              );
            })}
            {!data.items.length && (
              <tr>
                <td colSpan={6} className="empty">
                  <b>No customers match</b>Try another filter or clear the search.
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
