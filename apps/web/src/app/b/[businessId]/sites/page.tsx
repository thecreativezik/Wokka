import type { Metadata } from "next";
import { SitesView } from "@/components/pages/sites-view";
import { api } from "@/lib/api.server";
import { loadBusiness, withToken } from "@/lib/data.server";

export const metadata: Metadata = { title: "Sites" };

export default async function SitesPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  await loadBusiness(businessId);
  const [catalogue, upcoming] = await withToken(`/b/${businessId}/sites`, (token) =>
    Promise.all([
      api("catalogue", {}),
      api(
        "listJobs",
        {
          query: {
            businessId,
            status: ["quoted", "paid", "assigned", "in_progress"],
            from: new Date().toISOString(),
            order: "asc",
            limit: 100,
          },
        },
        token,
      ),
    ]),
  );
  const counts: Record<string, number> = {};
  for (const j of upcoming.items) counts[j.site.id] = (counts[j.site.id] ?? 0) + 1;
  return <SitesView zones={catalogue.zones} upcoming={counts} />;
}
