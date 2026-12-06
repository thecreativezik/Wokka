import { type CatalogueResponse, type QuoteResponse, routes } from "@wokka/contracts";
import { itemsForZone } from "@wokka/core";
import type { Hono } from "hono";
import { HttpError } from "../errors";
import { mount } from "../http";
import type { Deps } from "../store/types";
import { ghs, priceForSite, toQuoteLines } from "./pricing";

export function registerCatalogueRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.catalogue, async ({ query }): Promise<CatalogueResponse> => {
    const card = await deps.data.loadRateCard();
    const zoneId = query.zoneId ?? null;
    if (zoneId && !card.zones.some((z) => z.id === zoneId && z.enabled)) {
      throw new HttpError(422, "zone_unavailable", "We don't cover that area yet.");
    }
    return {
      rateCardId: card.rateCardId,
      zones: card.zones.filter((z) => z.enabled).map(({ id, code, name }) => ({ id, code, name })),
      categories: card.categories
        .filter((c) => c.enabled)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          description: c.description,
          pricingModel: c.pricingModel,
          items: itemsForZone(card, c.id, zoneId).map((i) => ({
            id: i.id,
            code: i.code,
            name: i.name,
            description: i.description,
            unit: i.unit,
            unitPrice: ghs(i.unitPricePesewas),
            minQuantity: i.minQuantity,
            maxQuantity: i.maxQuantity,
            quantityStep: i.quantityStep,
            isAddon: i.isAddon,
          })),
        })),
    };
  });

  mount(app, deps, routes.quote, async ({ user, body }): Promise<QuoteResponse> => {
    const { priced, expiresAt } = await priceForSite(deps, user, body);
    return {
      rateCardId: priced.rateCardId,
      categoryCode: priced.categoryCode,
      zoneId: priced.zoneId,
      lines: toQuoteLines(priced),
      total: ghs(priced.totalPesewas),
      expiresAt,
    };
  });
}
