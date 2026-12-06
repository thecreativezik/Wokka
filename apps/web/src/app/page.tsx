import { redirect } from "next/navigation";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

/** Sends people where they belong: login, setting up a business, or their board. */
export default async function Home() {
  const me = await readFor("/", (token) => api("me", {}, token));
  const business = me.businesses[0];
  redirect(business ? `/b/${business.id}` : "/onboarding");
}
