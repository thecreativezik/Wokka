import type { QuoteItemInput, QuoteLine } from "@wokka/contracts";
import { assertBookable, type PricedJob, priceJob } from "@wokka/core";
import { HttpError, notFound } from "../errors";
import { liveSettings } from "../ops/live-settings";
import type { AuthUser, Deps, SiteRef } from "../store/types";

export const ghs = (amount: number) => ({ amount, currency: "GHS" as const });

/**
 * Shared by POST /quotes and POST /jobs so a booking is always priced exactly like its quote:
 * the site's zone (the user must be able to see the site), the booking window, then the rate card.
 */
export async function priceForSite(
  deps: Deps,
  user: AuthUser,
  input: { siteId: string; categoryCode: string; scheduledStart: string; items: QuoteItemInput[] },
): Promise<{ site: SiteRef; priced: PricedJob; expiresAt: string }> {
  const site = await deps.data.getSite(user, input.siteId);
  if (!site) throw notFound("Site");
  if (!site.zoneId) {
    throw new HttpError(
      422,
      "site_not_in_zone",
      "This site hasn't been placed in a service area yet.",
    );
  }
  const now = deps.now();
  const settings = await liveSettings(deps);
  assertBookable(new Date(input.scheduledStart), now, settings.booking);
  const card = await deps.data.loadRateCard();
  const priced = priceJob(card, {
    categoryCode: input.categoryCode,
    zoneId: site.zoneId,
    items: input.items,
  });
  return {
    site,
    priced,
    expiresAt: new Date(now.getTime() + settings.quoteHoldMinutes * 60_000).toISOString(),
  };
}

export function toQuoteLines(priced: PricedJob): QuoteLine[] {
  return priced.lines.map((l) => ({
    rateItemId: l.rateItemId,
    description: l.description,
    unit: l.unit,
    quantity: l.quantity,
    unitPrice: ghs(l.unitPricePesewas),
    total: ghs(l.totalPesewas),
  }));
}
