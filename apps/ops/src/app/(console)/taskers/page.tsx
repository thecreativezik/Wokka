import type { Metadata } from "next";
import { TaskersView } from "@/components/taskers";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Taskers" };

export default async function TaskersPage(props: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await props.searchParams;
  const data = await readFor("/taskers", (t) =>
    api("opsTaskers", { query: { status: "all", limit: 50, ...(q ? { q } : {}) } }, t),
  );
  return <TaskersView initial={data} initialQ={q ?? ""} />;
}
