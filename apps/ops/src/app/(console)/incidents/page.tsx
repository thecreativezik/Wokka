import type { Metadata } from "next";
import { IncidentsView } from "@/components/incidents";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Incidents" };

export default async function IncidentsPage() {
  const data = await readFor("/incidents", (t) =>
    api("opsIncidents", { query: { status: "open", limit: 50 } }, t),
  );
  return <IncidentsView initial={data} />;
}
