import type { Metadata } from "next";
import { CustomersView } from "@/components/customers";
import { api } from "@/lib/api.server";
import { readFor } from "@/lib/session.server";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage(props: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await props.searchParams;
  const data = await readFor("/customers", (t) =>
    api("opsCustomers", { query: { kind: "all", limit: 50, ...(q ? { q } : {}) } }, t),
  );
  return <CustomersView initial={data} initialQ={q ?? ""} />;
}
