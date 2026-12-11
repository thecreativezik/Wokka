import type { Metadata } from "next";
import { TeamView } from "@/components/team";
import { ApiFailure, api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Team and audit log" };

export default async function TeamPage() {
  const forbidden = (e: unknown) => {
    if (e instanceof ApiFailure && e.status === 403) return null;
    throw e;
  };
  const [staff, audit] = await Promise.all([
    readFor("/team", (t) => api("opsStaff", {}, t)).catch(forbidden),
    readFor("/team", (t) => api("opsAudit", { query: { limit: 50 } }, t)).catch(forbidden),
  ]);
  return <TeamView staff={staff} audit={audit} />;
}
