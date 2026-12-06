import type { Metadata } from "next";
import { BookingsView } from "@/components/pages/bookings-view";
import { api } from "@/lib/api.server";
import { VIEWS, type View } from "@/lib/bookings";
import { loadBusiness, withToken } from "@/lib/data.server";

export const metadata: Metadata = { title: "Bookings" };

export default async function BookingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { businessId } = await params;
  const raw = (await searchParams).view;
  const view: View = VIEWS.some((v) => v.key === raw) ? (raw as View) : "upcoming";
  await loadBusiness(businessId);
  const query = VIEWS.find((v) => v.key === view)?.query(businessId, new Date().toISOString());
  const page = await withToken(`/b/${businessId}/bookings`, (token) =>
    api("listJobs", { query }, token),
  );
  return <BookingsView key={view} view={view} first={page} />;
}
