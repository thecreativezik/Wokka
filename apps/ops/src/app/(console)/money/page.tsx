import type { Metadata } from "next";
import { MoneyView } from "@/components/money";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Money" };

export default async function MoneyPage() {
  const data = await readFor("/money", (t) => api("opsMoney", {}, t));
  return <MoneyView data={data} />;
}
