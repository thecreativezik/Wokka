import { routes } from "@wokka/contracts";
import { customerCanCancel } from "@wokka/core";
import type { Hono } from "hono";
import { HttpError, notFound } from "../errors";
import { mount } from "../http";
import type { AuthUser, Deps, JobRef } from "../store/types";
import { priceForSite } from "./pricing";

/** The customer who booked, or any member of the job's business. Never the tasker. */
export async function bookerRole(
  deps: Deps,
  user: AuthUser,
  job: Pick<JobRef, "businessId" | "customerUserId">,
) {
  if (job.businessId) {
    return (await deps.jobs.isBusinessMember(user, job.businessId))
      ? ("business_member" as const)
      : null;
  }
  return job.customerUserId === user.id ? ("customer" as const) : null;
}

export function registerJobRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.createJob, async ({ user, body }) => {
    const { site, priced, expiresAt } = await priceForSite(deps, user, body);
    if (body.businessId !== undefined && body.businessId !== site.businessId) {
      throw new HttpError(422, "site_mismatch", "That site belongs to a different account.");
    }
    if (site.businessId && !(await deps.jobs.isBusinessMember(user, site.businessId))) {
      throw notFound("Site");
    }
    const jobId = await deps.jobs.create({
      customerUserId: user.id,
      businessId: site.businessId,
      siteId: site.id,
      scheduledStart: body.scheduledStart,
      quoteExpiresAt: expiresAt,
      customerNotes: body.customerNotes ?? null,
      actorKind: site.businessId ? "business_member" : "customer",
      priced,
    });
    const job = await deps.jobs.get(user, jobId);
    if (!job) throw new Error(`job ${jobId} was created but can't be read back`);
    return job;
  });

  mount(app, deps, routes.listJobs, async ({ user, query }) => {
    if (query.businessId && !(await deps.jobs.isBusinessMember(user, query.businessId))) {
      throw notFound("Business");
    }
    return deps.jobs.list(user, query);
  });

  mount(app, deps, routes.getJob, async ({ user, params }) => {
    const job = await deps.jobs.get(user, params.jobId);
    if (!job) throw notFound("Job");
    return job;
  });

  mount(app, deps, routes.cancelJob, async ({ user, params, body }) => {
    const ref = await deps.jobs.getRef(user, params.jobId);
    if (!ref) throw notFound("Job");
    const role = await bookerRole(deps, user, ref);
    if (!role)
      throw new HttpError(403, "forbidden", "Only the person or business who booked can cancel.");
    if (!customerCanCancel(ref.status)) {
      throw new HttpError(
        422,
        "cannot_cancel",
        "This job has started. Message us and we'll sort it out.",
      );
    }
    if (ref.status !== "requested" && ref.status !== "quoted") {
      // Paid jobs need a refund, which arrives with payments.
      throw new HttpError(
        422,
        "cancel_needs_refund",
        "This job is paid. Message us to cancel and get a refund.",
      );
    }
    await deps.jobs.cancel(ref.id, { userId: user.id, actorKind: role }, body.reason);
    const job = await deps.jobs.get(user, ref.id);
    if (!job) throw notFound("Job");
    return job;
  });
}
