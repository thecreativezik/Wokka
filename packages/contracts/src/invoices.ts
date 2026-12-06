import { z } from "zod";
import { Code, Id, IsoDateTime, Money } from "./common";
import { MomoNetwork } from "./enums";
import { QuoteLine } from "./quotes";
import { IsoDate } from "./schedules";

/** open: the month is still running. issued: sent, awaiting payment. */
export const InvoiceStatus = z.enum(["open", "issued", "paid", "overdue"]);
export type InvoiceStatus = z.infer<typeof InvoiceStatus>;

/** A monthly statement of a business's jobs (all of them, prepaid or invoiced). */
export const InvoiceSummary = z.object({
  id: Id,
  number: z.string(),
  periodStart: IsoDate,
  periodEnd: IsoDate,
  status: InvoiceStatus,
  total: Money,
  jobCount: z.number().int().nonnegative(),
  issuedAt: IsoDateTime.nullable(),
  dueAt: IsoDateTime.nullable(),
  paidAt: IsoDateTime.nullable(),
  /** Signed, expires after about an hour. */
  pdfUrl: z.url().nullable(),
});
export type InvoiceSummary = z.infer<typeof InvoiceSummary>;

export const ListInvoicesResponse = z.object({ items: z.array(InvoiceSummary) });
export type ListInvoicesResponse = z.infer<typeof ListInvoicesResponse>;

export const InvoiceLine = z.object({
  jobId: Id,
  ref: z.string(),
  date: IsoDateTime,
  site: z.object({ id: Id, name: z.string() }),
  category: z.object({ code: Code, name: z.string() }),
  total: Money,
});
export type InvoiceLine = z.infer<typeof InvoiceLine>;

export const InvoiceDetail = InvoiceSummary.extend({
  businessName: z.string(),
  lines: z.array(InvoiceLine),
});
export type InvoiceDetail = z.infer<typeof InvoiceDetail>;

/** GET /jobs/:jobId/receipt — for a paid job. 404 until it's paid. */
export const Receipt = z.object({
  number: z.string(),
  jobId: Id,
  jobRef: z.string(),
  businessName: z.string().nullable(),
  paidAt: IsoDateTime,
  method: z.enum(["mobile_money", "card"]),
  network: MomoNetwork.nullable(),
  /** e.g. "+233 •• ••• 4987" */
  phoneMasked: z.string().nullable(),
  lines: z.array(QuoteLine),
  total: Money,
});
export type Receipt = z.infer<typeof Receipt>;
