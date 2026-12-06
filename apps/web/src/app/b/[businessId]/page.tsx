import type { JobStatus } from "@wokka/contracts";
import type { Metadata } from "next";
import { Board } from "@/components/board/board";
import { api } from "@/lib/api.server";
import { loadBusiness, withToken } from "@/lib/data.server";
import { addDays, isoAt } from "@/lib/format";

export const metadata: Metadata = { title: "Overview" };

const SPENT: JobStatus[] = [
  "paid",
  "assigned",
  "in_progress",
  "completed",
  "confirmed",
  "paid_out",
  "disputed",
];

export default async function OverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ week?: string }>;
}) {
  const { businessId } = await params;
  const raw = Number.parseInt((await searchParams).week ?? "0", 10);
  const week = Number.isFinite(raw) ? Math.max(-4, Math.min(8, raw)) : 0;
  const { today } = await loadBusiness(businessId);
  const from = addDays(today, week * 7);
  const monthStart = `${today.slice(0, 8)}01`;
  const path = `/b/${businessId}${week ? `?week=${week}` : ""}`;

  const [weekJobs, needs, live, month, first] = await withToken(path, (token) =>
    Promise.all([
      api(
        "listJobs",
        {
          query: {
            businessId,
            from: isoAt(from, "00:00"),
            to: isoAt(addDays(from, 7), "00:00"),
            order: "asc",
            limit: 100,
          },
        },
        token,
      ),
      api(
        "listJobs",
        { query: { businessId, status: ["quoted", "completed"], order: "asc", limit: 12 } },
        token,
      ),
      api(
        "listJobs",
        { query: { businessId, status: ["in_progress"], order: "asc", limit: 6 } },
        token,
      ),
      api(
        "listJobs",
        { query: { businessId, status: SPENT, from: isoAt(monthStart, "00:00"), limit: 100 } },
        token,
      ),
      api("listJobs", { query: { businessId, limit: 1 } }, token),
    ]),
  );

  const now = Date.now();
  return (
    <Board
      week={week}
      weekJobs={weekJobs.items}
      needs={needs.items.filter((j) => j.status !== "quoted" || Date.parse(j.scheduledStart) > now)}
      live={live.items}
      monthSpend={{ amount: month.items.reduce((sum, j) => sum + (j.total?.amount ?? 0), 0) }}
      hasHistory={first.items.length > 0}
    />
  );
}
