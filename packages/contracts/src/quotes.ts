import { z } from "zod";
import { Code, Id, IsoDateTime, Money } from "./common";
import { PricingUnit } from "./enums";

export const QuoteItemInput = z.object({
  rateItemId: Id,
  quantity: z.number().positive(),
});
export type QuoteItemInput = z.infer<typeof QuoteItemInput>;

/**
 * POST /quotes — price a job from the rate card. Pure calculation: nothing is booked.
 * The web booking form calls this on every change; the WhatsApp agent calls the same engine.
 */
export const QuoteRequest = z.object({
  categoryCode: Code,
  siteId: Id,
  scheduledStart: z.iso.datetime({ offset: true }),
  items: z.array(QuoteItemInput).min(1),
});
export type QuoteRequest = z.infer<typeof QuoteRequest>;

export const QuoteLine = z.object({
  rateItemId: Id,
  description: z.string(),
  unit: PricingUnit,
  quantity: z.number().positive(),
  unitPrice: Money,
  total: Money,
});
export type QuoteLine = z.infer<typeof QuoteLine>;

export const QuoteResponse = z.object({
  rateCardId: Id,
  categoryCode: Code,
  zoneId: Id,
  lines: z.array(QuoteLine),
  /** The one all-in price the customer pays. */
  total: Money,
  /** After this the price must be requoted before booking. */
  expiresAt: IsoDateTime,
});
export type QuoteResponse = z.infer<typeof QuoteResponse>;
