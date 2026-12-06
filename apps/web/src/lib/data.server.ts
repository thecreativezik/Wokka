import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { api } from "./api.server";
import { todayLocal } from "./format";
import { readFor } from "./session.server";

/**
 * Reads shared by the business layout and its pages. `cache` dedupes them within one request,
 * so the layout and a page asking for `me` cost one API call.
 */
export const loadMe = cache((path: string) => readFor(path, (token) => api("me", {}, token)));

export const loadBusiness = cache(async (businessId: string) => {
  const path = `/b/${businessId}`;
  const me = await loadMe(path);
  const business = me.businesses.find((b) => b.id === businessId);
  if (!business) notFound();
  const sites = await readFor(path, (token) => api("listSites", { params: { businessId } }, token));
  return { me, business, sites: sites.items, today: todayLocal() };
});

export const withToken = <T>(path: string, fn: (token: string) => Promise<T>) => readFor(path, fn);
