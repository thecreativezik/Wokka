import type { JobStatus } from "@wokka/contracts";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Board } from "@/components/board/board";
import { api } from "@/lib/api.server";
import { addDays, isoAt, todayLocal } from "@/lib/format";
import { readFor } from "@/lib/session.server";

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

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ week?: string }>;
}) {
  const { businessId } = await params;
  const raw = Number.parseInt((await searchParams).week ?? "0", 10);
  const week = Number.isFinite(raw) ? Math.max(-4, Math.min(8, raw)) : 0;
  const path = `/b/${businessId}${week ? `?week=${week}` : ""}`;
  const today = todayLocal();
  const from = addDays(today, week * 7);
  const monthStart = `${today.slice(0, 8)}01`;

  const data = await readFor(path, async (token) => {
    const me = await api("me", {}, token);
    const business = me.businesses.find((b) => b.id === businessId);
    if (!business) return null;
    const [sites, weekJobs, needs, live, month, first] = await Promise.all([
      api("listSites", { params: { businessId } }, token),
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
    ]);
    return {
      me,
      business,
      sites: sites.items,
      weekJobs: weekJobs.items,
      needs: needs.items,
      live: live.items,
      month: month.items,
      hasHistory: first.items.length > 0,
    };
  });

  if (!data) notFound();
  if (!data.sites.length) redirect(`/onboarding?business=${businessId}`);

  const now = Date.now();
  const needs = data.needs.filter(
    (j) => j.status !== "quoted" || Date.parse(j.scheduledStart) > now,
  );
  const monthSpend = { amount: data.month.reduce((sum, j) => sum + (j.total?.amount ?? 0), 0) };

  return (
    <Board
      business={data.business}
      user={{
        fullName: data.me.user.fullName,
        phone: data.me.user.phone,
        photoUrl: data.me.user.photoUrl,
      }}
      sites={data.sites}
      week={week}
      today={today}
      weekJobs={data.weekJobs}
      needs={needs}
      live={data.live}
      monthSpend={monthSpend}
      hasHistory={data.hasHistory}
      testMode={process.env.NODE_ENV !== "production"}
    />
  );
}
