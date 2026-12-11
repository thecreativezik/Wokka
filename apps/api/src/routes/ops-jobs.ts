import { routes } from "@wokka/contracts";
import type { Hono } from "hono";
import { notFound } from "../errors";
import { mount } from "../http";
import { jobCan } from "../ops/can";
import { liveSettings } from "../ops/live-settings";
import type { Deps } from "../store/types";

export function registerOpsJobRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.opsSearch, ({ staff, query }) =>
    deps.opsJobs.search(query.q, staff.role),
  );

  mount(app, deps, routes.opsJobs, ({ query }) => deps.opsJobs.list(query, deps.now()));

  mount(app, deps, routes.opsJob, async ({ staff, params }) => {
    const found = await deps.opsJobs.detail(params.jobId, staff.role, deps.now());
    if (!found) throw notFound("Job");
    const { paidPesewas, ...detail } = found;
    const settings = await liveSettings(deps);
    return {
      ...detail,
      can: jobCan(
        staff.role,
        {
          status: detail.header.status,
          hasTasker: detail.header.tasker !== null,
          paidPesewas,
          refundedPesewas: detail.header.money.refunded.amount,
        },
        { dispatchPaused: settings.dispatchPaused || settings.dispatchPausedZones.length > 0 },
      ),
    };
  });

  mount(app, deps, routes.opsJobCandidates, async ({ params }) => {
    const items = await deps.opsJobs.candidates(params.jobId);
    if (!items) throw notFound("Job");
    return { items, total: items.length };
  });
}
