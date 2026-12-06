import { routes } from "@wokka/contracts";
import type { Hono } from "hono";
import { HttpError, notFound } from "../errors";
import { mount } from "../http";
import type { Deps } from "../store/types";

async function assertZoneOpen(deps: Deps, zoneId: string | undefined) {
  if (zoneId === undefined) return;
  const card = await deps.data.loadRateCard();
  if (!card.zones.some((z) => z.id === zoneId && z.enabled)) {
    throw new HttpError(422, "zone_unavailable", "We don't cover that area yet.");
  }
}

export function registerSiteRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.listSites, async ({ user, params }) => {
    const items = await deps.sites.list(user, params.businessId);
    if (!items) throw notFound("Business");
    return { items };
  });

  mount(app, deps, routes.createSite, async ({ user, params, body }) => {
    if (!(await deps.jobs.isBusinessMember(user, params.businessId))) throw notFound("Business");
    await assertZoneOpen(deps, body.zoneId);
    return deps.sites.create(user, params.businessId, body);
  });

  mount(app, deps, routes.updateSite, async ({ user, params, body }) => {
    await assertZoneOpen(deps, body.zoneId);
    const site = await deps.sites.update(user, params.siteId, body);
    if (!site) throw notFound("Site");
    return site;
  });
}
