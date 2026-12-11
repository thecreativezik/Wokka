import { type OpsJobAction, type OpsJobDetail, routes, type StaffRole } from "@wokka/contracts";
import type { Context, Hono } from "hono";
import { splitPriceForTasker } from "../demo/setup";
import { HttpError, notFound } from "../errors";
import { mount } from "../http";
import { jobCan } from "../ops/can";
import { liveSettings } from "../ops/live-settings";
import type { Deps } from "../store/types";

type Staff = { userId: string; role: StaffRole };

/** The job as the console sees it, with what this staff member may do to it now. */
async function jobView(deps: Deps, jobId: string, staff: Staff): Promise<OpsJobDetail> {
  const found = await deps.opsJobs.detail(jobId, staff.role, deps.now());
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
}

/**
 * Runs a job action only if `can` allows it right now (the same rule the console shows on the
 * button), then returns the job as it is afterwards plus the audit entry id.
 */
async function act(
  deps: Deps,
  jobId: string,
  staff: Staff,
  action: OpsJobAction,
  run: (before: OpsJobDetail) => Promise<number>,
) {
  const before = await jobView(deps, jobId, staff);
  const allowed = before.can[action];
  if (!allowed?.allowed)
    throw new HttpError(409, "not_allowed", allowed?.reason ?? "Not allowed right now.");
  const auditId = await run(before);
  return { item: await jobView(deps, jobId, staff), auditId };
}

/** Money actions must carry an Idempotency-Key so a retried click can't pay out twice. */
function idempotencyKey(c: Context) {
  const key = c.req.header("idempotency-key")?.trim();
  if (!key || key.length > 200)
    throw new HttpError(
      400,
      "idempotency_key_required",
      "Send an Idempotency-Key header with money actions.",
    );
  return key;
}

export function registerOpsJobRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.opsSearch, ({ staff, query }) =>
    deps.opsJobs.search(query.q, staff.role),
  );

  mount(app, deps, routes.opsJobs, ({ query }) => deps.opsJobs.list(query, deps.now()));

  mount(app, deps, routes.opsJob, ({ staff, params }) => jobView(deps, params.jobId, staff));

  mount(app, deps, routes.opsJobCandidates, async ({ params }) => {
    const items = await deps.opsJobs.candidates(params.jobId);
    if (!items) throw notFound("Job");
    return { items, total: items.length };
  });

  mount(app, deps, routes.opsAssignJob, ({ staff, params, body }) =>
    act(deps, params.jobId, staff, "assign", async () =>
      deps.opsActions.assign(
        params.jobId,
        body.taskerId,
        await splitPriceForTasker(deps, params.jobId, body.taskerId),
        staff.userId,
        body.reason ?? { code: "dispatch" },
      ),
    ),
  );

  mount(app, deps, routes.opsReassignJob, ({ staff, params, body }) =>
    act(deps, params.jobId, staff, "reassign", async () =>
      deps.opsActions.assign(
        params.jobId,
        body.taskerId,
        await splitPriceForTasker(deps, params.jobId, body.taskerId),
        staff.userId,
        body.reason ?? { code: "better_fit" },
      ),
    ),
  );

  mount(app, deps, routes.opsStandbyJob, ({ staff, params, body }) =>
    act(deps, params.jobId, staff, "standby", async (before) => {
      let taskerId = body.taskerId;
      if (!taskerId) {
        // The best-ranked candidate who isn't the no-show and has nothing clashing.
        const ranked = (await deps.opsJobs.candidates(params.jobId)) ?? [];
        taskerId = ranked.find(
          (c) => c.taskerId !== before.header.tasker?.id && !c.conflicts.length,
        )?.taskerId;
        if (!taskerId)
          throw new HttpError(
            409,
            "no_standby",
            "No free standby tasker right now. Pick one by hand.",
          );
      }
      return deps.opsActions.standby(
        params.jobId,
        taskerId,
        await splitPriceForTasker(deps, params.jobId, taskerId),
        staff.userId,
        body.reason,
      );
    }),
  );

  mount(app, deps, routes.opsCancelJob, ({ staff, params, body, c }) => {
    const key = idempotencyKey(c);
    return act(deps, params.jobId, staff, "cancel", (before) =>
      deps.opsActions.cancel(
        params.jobId,
        staff.userId,
        body.reason,
        key,
        refundsSimulated(deps, before),
      ),
    );
  });

  mount(app, deps, routes.opsRefundJob, async ({ staff, params, query, body, c }) => {
    const basis = await deps.opsActions.refundBasis(params.jobId);
    if (!basis) throw notFound("Job");
    const left = basis.paid - basis.refunded;
    const amount = body.amount.amount;
    if (amount <= 0) throw new HttpError(422, "invalid_amount", "Enter an amount above zero.");
    if (amount > left)
      throw new HttpError(
        422,
        "too_much",
        `Only GHS ${(left / 100).toFixed(2)} is left to refund.`,
      );
    // Before the work is done nothing comes from the tasker; afterwards their share, pro rata.
    const workDone = ["completed", "confirmed", "disputed", "paid_out"].includes(basis.status);
    const fromTasker =
      workDone && basis.pricePesewas > 0
        ? Math.round((amount * basis.taskerPayoutPesewas) / basis.pricePesewas)
        : 0;
    const simulated = deps.demo !== null || basis.simulated;
    const money = (n: number) => ({ amount: n, currency: "GHS" as const });
    const preview = {
      customerGets: money(amount),
      fromTasker: money(fromTasker),
      fromCommission: money(amount - fromTasker),
      leftToRefund: money(left - amount),
      simulated,
    };
    if (query.dryRun) return { preview, item: null, auditId: null };
    const key = idempotencyKey(c);
    const done = await act(deps, params.jobId, staff, "refund", () =>
      deps.opsActions.refund(params.jobId, amount, staff.userId, body.reason, key, simulated),
    );
    return { preview, ...done };
  });

  mount(app, deps, routes.opsAdjustPrice, ({ staff, params, body }) =>
    act(deps, params.jobId, staff, "adjust_price", () =>
      deps.opsActions.adjustPrice(params.jobId, body.price.amount, staff.userId, body.reason),
    ),
  );

  mount(app, deps, routes.opsAddJobNote, ({ staff, params, body }) =>
    act(deps, params.jobId, staff, "note", () =>
      deps.opsActions.note(params.jobId, body.body, staff.userId),
    ),
  );
}

/** No refund reaches a processor in demo mode or for demo jobs: they're recorded as simulated. */
function refundsSimulated(deps: Deps, job: OpsJobDetail) {
  return deps.demo !== null || job.header.simulated;
}
