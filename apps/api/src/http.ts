import { can, type RouteDef } from "@wokka/contracts";
import type { Context, Hono } from "hono";
import type { z } from "zod";
import { HttpError } from "./errors";
import type { AuthUser, Deps, StaffContext } from "./store/types";

type Parsed<R, K extends string> = R extends { [P in K]: infer S extends z.ZodType }
  ? z.output<S>
  : undefined;

export interface Input<R extends RouteDef> {
  params: Parsed<R, "params">;
  query: Parsed<R, "query">;
  body: Parsed<R, "body">;
  user: R["auth"] extends "user" | "staff" ? AuthUser : null;
  staff: R["auth"] extends "staff" ? StaffContext : null;
  c: Context;
}

export type Handler<R extends RouteDef> = (input: Input<R>) => Promise<z.input<R["response"]>>;

/**
 * Registers one route from the @wokka/contracts registry. Params, query and body are parsed with
 * the contract's schemas (400 on failure), "user" routes require a valid Bearer token (401), and
 * outside production the response is checked against the contract so drift fails loudly.
 */
export function mount<R extends RouteDef>(app: Hono, deps: Deps, route: R, handler: Handler<R>) {
  app.on(route.method, route.path, async (c) => {
    const user = route.auth === "public" ? null : await authenticate(c, deps);
    const staff = route.auth === "staff" && user ? await authorizeStaff(deps, route, user) : null;
    const params = route.params ? route.params.parse(c.req.param()) : undefined;
    const query = route.query ? route.query.parse(flattenQuery(c.req.queries())) : undefined;
    const body = route.body ? route.body.parse(await readJson(c)) : undefined;

    const result = await handler({ params, query, body, user, staff, c } as Input<R>);

    if (deps.checkResponses) {
      const check = route.response.safeParse(result);
      if (!check.success) {
        console.error(
          `Response for ${route.method} ${route.path} breaks its contract`,
          check.error.issues,
        );
        throw new HttpError(500, "contract_violation", "The server sent an invalid response.");
      }
    }
    return route.status === 204 ? c.body(null, 204) : c.json(result, route.status);
  });
}

async function authenticate(c: Context, deps: Deps): Promise<AuthUser> {
  const header = c.req.header("authorization") ?? "";
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new HttpError(401, "unauthorized", "Log in to continue.");
  const verified = await deps.auth.verifyAccessToken(token);
  if (!verified)
    throw new HttpError(401, "unauthorized", "Your session has expired. Log in again.");
  return {
    id: verified.userId,
    accessToken: token,
    sessionId: verified.sessionId,
    aal: verified.aal,
  };
}

/**
 * Console routes: an active staff member, the second factor passed for this session (TOTP aal2 in
 * production, the demo code in demo mode) unless the route opts out, and the route's capability.
 */
async function authorizeStaff(deps: Deps, route: RouteDef, user: AuthUser): Promise<StaffContext> {
  const member = await deps.ops.getStaff(user.id);
  if (member?.status !== "active") {
    throw new HttpError(403, "not_staff", "This console is for Wokka staff.", {
      demoCanJoin: deps.demo !== null,
    });
  }
  if (route.twoFactor !== false && !(await secondFactorPassed(deps, user))) {
    throw new HttpError(401, "two_factor_required", "Enter your 2FA code to continue.");
  }
  if (route.capability && !can(member.role, route.capability)) {
    throw new HttpError(403, "forbidden", `Your role (${member.role}) can't do this.`, {
      capability: route.capability,
    });
  }
  void deps.ops.touch(user.id, deps.now()).catch(() => undefined);
  return { userId: user.id, role: member.role };
}

export async function secondFactorPassed(deps: Deps, user: AuthUser): Promise<boolean> {
  if (deps.demo) {
    return user.sessionId ? deps.ops.isSessionVerified(user.sessionId, user.id, deps.now()) : false;
  }
  return user.aal === "aal2";
}

async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new HttpError(400, "invalid_json", "The request body must be JSON.");
  }
}

/** ?a=1&b=2&b=3 -> { a: "1", b: ["2", "3"] } */
function flattenQuery(q: Record<string, string[]>): Record<string, string | string[]> {
  return Object.fromEntries(
    Object.entries(q).map(([k, v]) => [k, v.length === 1 ? (v[0] ?? "") : v]),
  );
}
