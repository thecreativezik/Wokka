import { type AppConfig, routes } from "@wokka/contracts";
import type { Hono } from "hono";
import { demoPhoto } from "../demo/images";
import { splitPriceForTasker } from "../demo/setup";
import { HttpError, notFound } from "../errors";
import { mount } from "../http";
import { assertDispatchOpen, liveSettings } from "../ops/live-settings";
import type { Actor, Deps } from "../store/types";
import { bookerRole } from "./jobs";

export function registerConfigRoute(app: Hono, deps: Deps) {
  mount(app, deps, routes.config, async (): Promise<AppConfig> => {
    const demo = deps.demo;
    const live = await liveSettings(deps);
    return {
      booking: { ...live.booking, quoteHoldMinutes: live.quoteHoldMinutes },
      demoMode: demo !== null,
      demo: demo
        ? {
            otpCode: demo.otpCode,
            approvePaymentAfterSeconds: demo.approvePaymentAfterSeconds,
            failingPaymentPhone: demo.failingPaymentPhone,
            paymentOtpCode: demo.paymentOtpCode,
          }
        : null,
    };
  });
}

/** Registered only in demo mode; otherwise these paths are plain 404s. */
export function registerDemoRoutes(app: Hono, deps: Deps) {
  const demo = deps.demo;
  if (!demo) return;
  const ops: Actor = { kind: "ops", userId: null };
  const rooms = ["Living room", "Kitchen"];

  mount(app, deps, routes.demoJobAction, async ({ user, params, body }) => {
    const ref = await deps.jobs.getRef(user, params.jobId);
    if (!ref) throw notFound("Job");
    if (!(await bookerRole(deps, user, ref))) {
      throw new HttpError(403, "forbidden", "Demo controls work on jobs you booked.");
    }
    if (body.action === "assign" || body.action === "no_show") {
      const site = await deps.data.getSite(
        user,
        (await deps.jobs.get(user, ref.id))?.site.id ?? "",
      );
      await assertDispatchOpen(deps, site?.zoneId ?? null);
    }
    const taskers = await demo.ensureTaskers();
    const now = deps.now();
    switch (body.action) {
      case "assign":
        await deps.lifecycle.assign(
          ref.id,
          taskers.primary,
          await splitPriceForTasker(deps, ref.id, taskers.primary),
          ops,
          "dispatched",
        );
        break;
      case "no_show": {
        const job = await deps.lifecycle.get(ref.id);
        const standby =
          job?.assignedTaskerId === taskers.primary ? taskers.standby : taskers.primary;
        await deps.lifecycle.replaceNoShow(
          ref.id,
          standby,
          await splitPriceForTasker(deps, ref.id, standby),
          ops,
        );
        break;
      }
      case "check_in":
        await deps.lifecycle.checkIn(
          ref.id,
          now,
          rooms.map((r) => demoPhoto("before", r, ref.id)),
        );
        break;
      case "complete":
        await deps.lifecycle.complete(
          ref.id,
          now,
          rooms.map((r) => demoPhoto("after", r, ref.id)),
        );
        break;
      case "auto_confirm":
        await deps.lifecycle.confirm(
          ref.id,
          { kind: "system", userId: null },
          null,
          "auto-confirmed after 24 hours",
        );
        break;
    }
    const job = await deps.jobs.get(user, ref.id);
    if (!job) throw notFound("Job");
    return job;
  });

  mount(app, deps, routes.demoSeed, async ({ user }) => demo.seed(user));
}
