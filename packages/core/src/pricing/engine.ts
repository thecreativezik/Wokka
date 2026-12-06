import { DomainError } from "../errors";
import type { PricedJob, PricedLine, PriceRequest, RateCardSnapshot, RateItemRow } from "./types";

/** Quantities are numeric(10,2) in the database; compare them in hundredths to avoid float drift. */
const toHundredths = (n: number) => Math.round(n * 100);

/**
 * The items a customer in `zoneId` can buy in a category: zone overrides replace the default
 * row with the same code.
 */
export function itemsForZone(
  card: RateCardSnapshot,
  categoryId: string,
  zoneId: string | null,
): RateItemRow[] {
  const byCode = new Map<string, RateItemRow>();
  for (const item of card.items) {
    if (item.categoryId !== categoryId) continue;
    if (item.zoneId === null) {
      if (!byCode.has(item.code)) byCode.set(item.code, item);
    } else if (item.zoneId === zoneId) {
      byCode.set(item.code, item);
    }
  }
  return [...byCode.values()].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code),
  );
}

/**
 * Prices a job from the rate card. Deterministic and pure: the same card and request always
 * give the same price. This is the only place prices are calculated.
 */
export function priceJob(card: RateCardSnapshot, request: PriceRequest): PricedJob {
  const category = card.categories.find((c) => c.code === request.categoryCode);
  if (!category?.enabled) {
    throw new DomainError("category_unavailable", "That service isn't available yet.", {
      categoryCode: request.categoryCode,
    });
  }
  if (category.pricingModel !== "rate_card") {
    throw new DomainError(
      "needs_quote",
      "This service is priced by a tasker after an inspection.",
      {
        categoryCode: request.categoryCode,
      },
    );
  }
  const zone = card.zones.find((z) => z.id === request.zoneId);
  if (!zone?.enabled) {
    throw new DomainError("zone_unavailable", "We don't cover that area yet.", {
      zoneId: request.zoneId,
    });
  }
  if (request.items.length === 0) {
    throw new DomainError("no_items", "Choose at least one service item.");
  }

  const available = itemsForZone(card, category.id, zone.id);
  const byId = new Map(card.items.map((i) => [i.id, i]));
  const seen = new Set<string>();
  const lines: PricedLine[] = [];

  for (const requested of request.items) {
    const row = byId.get(requested.rateItemId);
    if (!row) {
      throw new DomainError("unknown_item", "One of the items isn't on the current rate card.", {
        rateItemId: requested.rateItemId,
      });
    }
    if (row.categoryId !== category.id) {
      throw new DomainError("wrong_category", `${row.name} isn't part of ${category.name}.`, {
        rateItemId: row.id,
      });
    }
    // Clients may send the default row's id; charge the zone's price for that code.
    const item = available.find((a) => a.code === row.code);
    if (!item) {
      throw new DomainError("unknown_item", `${row.name} isn't offered in ${zone.name}.`, {
        rateItemId: row.id,
      });
    }
    if (seen.has(item.code)) {
      throw new DomainError("duplicate_item", `${item.name} is listed twice.`, {
        rateItemId: row.id,
      });
    }
    seen.add(item.code);
    assertQuantity(item, requested.quantity);

    lines.push({
      rateItemId: item.id,
      description: item.name,
      unit: item.unit,
      quantity: requested.quantity,
      unitPricePesewas: item.unitPricePesewas,
      // Half-up to whole pesewas (fractional quantities such as 3.5 kg).
      totalPesewas: Math.round((item.unitPricePesewas * toHundredths(requested.quantity)) / 100),
    });
  }

  if (lines.every((l) => available.find((a) => a.id === l.rateItemId)?.isAddon)) {
    throw new DomainError("no_base_item", "Add-ons need a main service item.");
  }

  const order = new Map(available.map((a, i) => [a.id, i]));
  lines.sort((a, b) => (order.get(a.rateItemId) ?? 0) - (order.get(b.rateItemId) ?? 0));

  return {
    rateCardId: card.rateCardId,
    categoryId: category.id,
    categoryCode: category.code,
    zoneId: zone.id,
    lines,
    totalPesewas: lines.reduce((sum, l) => sum + l.totalPesewas, 0),
  };
}

function assertQuantity(item: RateItemRow, quantity: number): void {
  const q = toHundredths(quantity);
  const min = toHundredths(item.minQuantity);
  const max = item.maxQuantity === null ? null : toHundredths(item.maxQuantity);
  const step = toHundredths(item.quantityStep);
  const range = { min: item.minQuantity, max: item.maxQuantity, step: item.quantityStep };
  if (!Number.isFinite(quantity) || q < min || (max !== null && q > max)) {
    const limit =
      max === null ? `at least ${item.minQuantity}` : `${item.minQuantity}–${item.maxQuantity}`;
    throw new DomainError("quantity_out_of_range", `${item.name}: choose ${limit}.`, {
      rateItemId: item.id,
      ...range,
    });
  }
  if ((q - min) % step !== 0) {
    throw new DomainError("quantity_step", `${item.name}: use steps of ${item.quantityStep}.`, {
      rateItemId: item.id,
      ...range,
    });
  }
}
