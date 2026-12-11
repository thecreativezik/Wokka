import {
  type Control,
  can,
  type OpsMe,
  ROLE_CAPABILITIES,
  routes,
  type Setting,
  type StaffRole,
} from "@wokka/contracts";
import type { Hono } from "hono";
import { HttpError, notFound } from "../errors";
import { mount, secondFactorPassed } from "../http";
import { maskPhone } from "../ops/can";
import { CONTROL_INFO, SETTING_RULES } from "../ops/rules";
import type { AuthUser, Deps } from "../store/types";

/** Demo 2FA sessions last as long as a working day; production uses the token's own aal2. */
const DEMO_2FA_HOURS = 12;

async function meFor(deps: Deps, user: AuthUser): Promise<OpsMe> {
  const member = await deps.ops.getStaff(user.id);
  if (member?.status !== "active") {
    throw new HttpError(403, "not_staff", "This console is for Wokka staff.", {
      demoCanJoin: deps.demo !== null,
    });
  }
  return {
    user: { id: user.id, name: member.name, phone: member.phone },
    role: member.role,
    capabilities: [...ROLE_CAPABILITIES[member.role]],
    twoFactor: {
      verified: await secondFactorPassed(deps, user),
      method: deps.demo ? "demo" : "totp",
    },
    demoMode: deps.demo !== null,
  };
}

function toControl(s: Setting): Control {
  const info = CONTROL_INFO[s.key] ?? { capability: "staff.manage", enforced: false, effect: "" };
  return { ...s, ...info };
}

function checkValue(key: string, value: unknown) {
  const rule = SETTING_RULES[key];
  if (!rule) throw new HttpError(422, "not_editable", `${key} can't be changed from the console.`);
  const parsed = rule.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(400, "invalid_request", "That value isn't allowed for this setting.", {
      issues: parsed.error.issues.map((i) => i.message),
    });
  }
  return parsed.data;
}

export function registerOpsRoutes(app: Hono, deps: Deps) {
  mount(app, deps, routes.opsMe, ({ user }) => meFor(deps, user));

  mount(app, deps, routes.opsTwoFactor, async ({ user, body }) => {
    if (!deps.demo) {
      throw new HttpError(
        422,
        "use_authenticator",
        "Use your authenticator app to finish signing in.",
      );
    }
    if (body.code !== deps.demo.otpCode) {
      throw new HttpError(
        401,
        "invalid_code",
        `That code is wrong. In demo mode it's ${deps.demo.otpCode}.`,
      );
    }
    if (!user.sessionId) throw new HttpError(401, "unauthorized", "Log in again.");
    await deps.ops.recordVerifiedSession(
      user.sessionId,
      user.id,
      "demo",
      new Date(deps.now().getTime() + DEMO_2FA_HOURS * 3_600_000),
    );
    return meFor(deps, user);
  });

  mount(app, deps, routes.opsCounts, () => deps.ops.counts(deps.now()));

  mount(app, deps, routes.opsSettings, async () => {
    const items = (await deps.ops.listSettings()).filter((s) => s.kind === "setting");
    return { items, total: items.length };
  });

  mount(app, deps, routes.opsUpdateSetting, async ({ staff, params, body }) => {
    if (params.key.startsWith("switch.")) {
      throw new HttpError(422, "use_controls", "Kill switches are changed from Controls.");
    }
    const value = checkValue(params.key, body.value);
    return deps.ops.updateSetting(
      params.key,
      value,
      body.expectedVersion,
      staff.userId,
      body.reason,
    );
  });

  mount(app, deps, routes.opsControls, async () => {
    const items = (await deps.ops.listSettings()).filter((s) => s.kind === "switch").map(toControl);
    return { items, total: items.length, demoMode: deps.demo !== null };
  });

  mount(app, deps, routes.opsUpdateControl, async ({ staff, params, body }) => {
    const info = CONTROL_INFO[params.key];
    if (!info) throw notFound("Control");
    if (!can(staff.role, info.capability as never)) {
      throw new HttpError(403, "forbidden", `Your role (${staff.role}) can't flip this switch.`, {
        capability: info.capability,
      });
    }
    const value = checkValue(params.key, body.value);
    const { item, auditId } = await deps.ops.updateSetting(
      params.key,
      value,
      body.expectedVersion,
      staff.userId,
      body.reason,
    );
    return { item: toControl(item), auditId };
  });

  mount(app, deps, routes.opsAudit, ({ query }) => deps.ops.listAudit(query));

  mount(app, deps, routes.opsStaff, async ({ staff }) => {
    const items = (await deps.ops.listStaff()).map((m) => ({
      ...m,
      phone: maskPhone(m.phone, staff.role),
    }));
    return { items, total: items.length };
  });

  // ----- demo mode only: 404 otherwise -----
  mount(app, deps, routes.opsDemoJoin, async ({ user, body }) => {
    if (!deps.demo) throw notFound("Route");
    const existing = await deps.ops.getStaff(user.id);
    if (existing?.role !== body.role || existing.status !== "active") {
      await deps.ops.setStaff(user.id, body.role as StaffRole, "active", user.id, "demo_join");
    }
    return meFor(deps, user);
  });

  mount(app, deps, routes.opsDemoSeed, async () => {
    if (!deps.demo) throw notFound("Route");
    return deps.demo.seedMarketplace();
  });
}
