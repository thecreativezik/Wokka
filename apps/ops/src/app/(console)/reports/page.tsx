import type { Metadata } from "next";
import { ReportsView } from "@/components/reports";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const [week, taskers] = await Promise.all([
    readFor("/reports", (t) => api("opsOverview", { query: { range: "week" } }, t)),
    readFor("/reports", (t) => api("opsTaskers", { query: { status: "active", limit: 200 } }, t)),
  ]);
  return <ReportsView week={week} taskers={taskers.items} />;
}
