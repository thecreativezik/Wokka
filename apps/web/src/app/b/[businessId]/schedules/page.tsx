import type { Metadata } from "next";
import { SchedulesView } from "@/components/pages/schedules-view";
import { api } from "@/lib/api.server";
import { loadBusiness, withToken } from "@/lib/data.server";

export const metadata: Metadata = { title: "Schedules" };

export default async function SchedulesPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  await loadBusiness(businessId);
  const [schedules, catalogue] = await withToken(`/b/${businessId}/schedules`, (token) =>
    Promise.all([api("listSchedules", { params: { businessId } }, token), api("catalogue", {})]),
  );
  const itemNames: Record<string, string> = {};
  for (const c of catalogue.categories) for (const i of c.items) itemNames[i.id] = i.name;
  return (
    <SchedulesView
      schedules={schedules.items.filter((s) => s.status !== "ended")}
      itemNames={itemNames}
    />
  );
}
