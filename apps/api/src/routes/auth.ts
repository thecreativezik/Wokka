import { routes } from "@wokka/contracts";
import type { Hono } from "hono";
import { mount } from "../http";
import type { Deps } from "../store/types";

/** Matches the hosted project's minimum gap between codes. */
const OTP_RETRY_SECONDS = 60;

export function registerAuthRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.requestOtp, async ({ body }) => {
    await deps.auth.requestOtp(body.phone);
    return { sentVia: "whatsapp" as const, retryAfterSeconds: OTP_RETRY_SECONDS };
  });

  mount(app, deps, routes.verifyOtp, ({ body }) => deps.auth.verifyOtp(body.phone, body.code));

  mount(app, deps, routes.refreshSession, ({ body }) => deps.auth.refresh(body.refreshToken));

  mount(app, deps, routes.me, ({ user }) => deps.data.getMe(user));

  mount(app, deps, routes.createBusiness, ({ user, body }) => deps.data.createBusiness(user, body));

  mount(app, deps, routes.updateMe, async ({ user, body }) => {
    await deps.data.updateMe(user, body);
    return deps.data.getMe(user);
  });
}
