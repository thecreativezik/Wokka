import type { Metadata } from "next";
import { TeamView } from "@/components/pages/team-view";
import { api } from "@/lib/api.server";
import { loadBusiness, withToken } from "@/lib/data.server";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  const { me, business } = await loadBusiness(businessId);
  const members = await withToken(`/b/${businessId}/team`, (token) =>
    api("listMembers", { params: { businessId } }, token),
  );
  return <TeamView members={members.items} meId={me.user.id} myRole={business.role} />;
}
