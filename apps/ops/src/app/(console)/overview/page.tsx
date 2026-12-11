import type { Metadata } from "next";
import { OverviewView } from "@/components/overview";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage(props: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await props.searchParams;
  const r = range === "week" ? "week" : "today";
  const data = await readFor("/overview", (t) => api("opsOverview", { query: { range: r } }, t));
  return <OverviewView initial={data} />;
}
