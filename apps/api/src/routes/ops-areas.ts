import { routes } from "@wokka/contracts";
import type { Hono } from "hono";
import { mount } from "../http";
import type { Deps } from "../store/types";

/** Overview, incidents, taskers, customers and money: the console's read side beyond jobs. */
export function registerOpsAreaRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.opsOverview, async ({ query }) => {
    const now = deps.now();
    const counts = await deps.ops.counts(now);
    return deps.opsAreas.overview(query.range, now, counts, deps.demo !== null);
  });
  mount(app, deps, routes.opsIncidents, ({ query }) => deps.opsAreas.incidents(query, deps.now()));
  mount(app, deps, routes.opsTaskers, ({ query, staff }) =>
    deps.opsAreas.taskers(query, staff.role, deps.now()),
  );
  mount(app, deps, routes.opsCustomers, ({ query, staff }) =>
    deps.opsAreas.customers(query, staff.role),
  );
  mount(app, deps, routes.opsMoney, () => deps.opsAreas.money(deps.demo !== null));
}
