import type { Metadata } from "next";
import { InvoicesView } from "@/components/pages/invoices-view";
import { api } from "@/lib/api.server";
import { loadBusiness, withToken } from "@/lib/data.server";

export const metadata: Metadata = { title: "Invoices" };

export default async function InvoicesPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  await loadBusiness(businessId);
  const invoices = await withToken(`/b/${businessId}/invoices`, async (token) => {
    const list = await api("listInvoices", { params: { businessId } }, token);
    return Promise.all(
      list.items.map((i) => api("getInvoice", { params: { invoiceId: i.id } }, token)),
    );
  });
  return <InvoicesView invoices={invoices} />;
}
