import type { PricingModel, PricingUnit } from "@wokka/contracts";

/** The slice of the active rate card the engine needs. Loaded by apps/api, never by the model. */
export interface RateCardSnapshot {
  rateCardId: string;
  zones: ReadonlyArray<{ id: string; code: string; name: string; enabled: boolean }>;
  categories: ReadonlyArray<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    enabled: boolean;
    pricingModel: PricingModel;
    sortOrder: number;
  }>;
  items: ReadonlyArray<RateItemRow>;
}

export interface RateItemRow {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  description: string | null;
  unit: PricingUnit;
  unitPricePesewas: number;
  minQuantity: number;
  maxQuantity: number | null;
  quantityStep: number;
  isAddon: boolean;
  /** null = every zone; otherwise overrides the same code in this zone. */
  zoneId: string | null;
  sortOrder: number;
}

export interface PriceRequest {
  categoryCode: string;
  zoneId: string;
  items: ReadonlyArray<{ rateItemId: string; quantity: number }>;
}

export interface PricedLine {
  rateItemId: string;
  description: string;
  unit: PricingUnit;
  quantity: number;
  unitPricePesewas: number;
  totalPesewas: number;
}

export interface PricedJob {
  rateCardId: string;
  categoryId: string;
  categoryCode: string;
  zoneId: string;
  lines: PricedLine[];
  totalPesewas: number;
}
