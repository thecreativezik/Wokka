import { type CatalogueResponse, type QuoteResponse, routes } from "@wokka/contracts";
import { assertBookable, itemsForZone, priceJob, QUOTE_TTL_MINUTES } from "@wokka/core";
import type { Hono } from "hono";
import { HttpError, notFound } from "../errors";
import { mount } from "../http";
import type { Deps } from "../store/types";

const ghs = (amount: number) => ({ amount, currency: "GHS" as const });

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
    const site = await deps.data.getSite(user, body.siteId);
    if (!site) throw notFound("Site");
    if (!site.zoneId) {
      throw new HttpError(
        422,
        "site_not_in_zone",
        "This site hasn't been placed in a service area yet.",
      );
    }
    const now = deps.now();
    assertBookable(new Date(body.scheduledStart), now);

    const card = await deps.data.loadRateCard();
    const priced = priceJob(card, {
      categoryCode: body.categoryCode,
      zoneId: site.zoneId,
      items: body.items,
    });

    return {
      rateCardId: priced.rateCardId,
      categoryCode: priced.categoryCode,
      zoneId: priced.zoneId,
      lines: priced.lines.map((l) => ({
        rateItemId: l.rateItemId,
        description: l.description,
        unit: l.unit,
        quantity: l.quantity,
        unitPrice: ghs(l.unitPricePesewas),
        total: ghs(l.totalPesewas),
      })),
      total: ghs(priced.totalPesewas),
      expiresAt: new Date(now.getTime() + QUOTE_TTL_MINUTES * 60_000).toISOString(),
    };
  });
}
