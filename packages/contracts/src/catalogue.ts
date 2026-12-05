import { z } from "zod";
import { Code, Id, Money } from "./common";
import { PricingModel, PricingUnit } from "./enums";

export const Zone = z.object({
  id: Id,
  code: Code,
  name: z.string(),
});
export type Zone = z.infer<typeof Zone>;

/** One priced line on the rate card. unitPrice is the all-in customer price. */
export const RateItem = z.object({
  id: Id,
  code: Code,
  name: z.string(),
  description: z.string().nullable(),
  unit: PricingUnit,
  unitPrice: Money,
  minQuantity: z.number().positive(),
  maxQuantity: z.number().positive().nullable(),
  quantityStep: z.number().positive(),
  isAddon: z.boolean(),
});
export type RateItem = z.infer<typeof RateItem>;

export const ServiceCategory = z.object({
  id: Id,
  code: Code,
  name: z.string(),
  description: z.string().nullable(),
  pricingModel: PricingModel,
  items: z.array(RateItem),
});
export type ServiceCategory = z.infer<typeof ServiceCategory>;

/**
 * GET /catalogue?zoneId= — enabled zones and categories with the active rate card.
 * With zoneId, items carry that zone's prices; without it, the default prices.
 */
export const CatalogueQuery = z.object({ zoneId: Id.optional() });
export type CatalogueQuery = z.infer<typeof CatalogueQuery>;

export const CatalogueResponse = z.object({
  rateCardId: Id,
  zones: z.array(Zone),
  categories: z.array(ServiceCategory),
});
export type CatalogueResponse = z.infer<typeof CatalogueResponse>;
