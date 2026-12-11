import { ControlMutation, OpsMe, SettingMutation, type StaffRole } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import type { DemoSettings } from "../store/types";
import { errorOf, fakeOps, ids, testApp } from "../test-support";

const demo: DemoSettings = {
  otpCode: "123456",
  approvePaymentAfterSeconds: 5,
  failingPaymentPhone: "+233200000000",
  paymentOtpCode: "123456",
  ensureTaskers: async () => ({ primary: "a", standby: "b" }),
  seed: async () => ({ businessId: ids.business, siteIds: [], jobIds: [] }),
  seedMarketplace: async () => ({
    alreadySeeded: false,
    created: { taskers: 30, customers: 18, businesses: 6, jobs: 180 },
  }),
};

/** A console session: the test user as staff with `role`, 2FA passed through the demo code. */
async function staffApp(role: StaffRole) {
  const ops = fakeOps();
  const t = testApp({ ops, demo });
  await ops.setStaff(ids.user, role, "active", ids.user, "test");
  const res = await t.call("POST", "/ops/auth/2fa", { code: "123456" });
  expect(res.status).toBe(200);
  return { ...t, ops };
}

describe("console access", () => {
  it("turns away people who aren't staff", async () => {
    const res = await testApp().call("GET", "/ops/me");
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toMatchObject({
      code: "not_staff",
      details: { demoCanJoin: false },
    });
  });

  it("requires the second factor in production (aal2) before anything but /ops/me", async () => {
    const ops = fakeOps();
    const { call } = testApp({ ops });
    await ops.setStaff(ids.user, "super_admin", "active", ids.user, "test");
    const me = OpsMe.parse(await (await call("GET", "/ops/me")).json());
    expect(me).toMatchObject({
      role: "super_admin",
      twoFactor: { verified: false, method: "totp" },
      demoMode: false,
    });
    expect((await errorOf(await call("GET", "/ops/counts"))).code).toBe("two_factor_required");
    expect((await errorOf(await call("POST", "/ops/auth/2fa", { code: "123456" }))).code).toBe(
      "use_authenticator",
    );
  });

  it("accepts the demo 2FA code in demo mode, and only that code", async () => {
    const ops = fakeOps();
    const { call } = testApp({ ops, demo });
    await ops.setStaff(ids.user, "ops", "active", ids.user, "test");
    expect((await call("POST", "/ops/auth/2fa", { code: "000000" })).status).toBe(401);
    const me = OpsMe.parse(await (await call("POST", "/ops/auth/2fa", { code: "123456" })).json());
    expect(me.twoFactor).toEqual({ verified: true, method: "demo" });
    expect(me.capabilities).toContain("dispatch");
    expect(me.capabilities).not.toContain("money.refund");
    expect((await call("GET", "/ops/counts")).status).toBe(200);
  });

  it("names the missing capability", async () => {
    const { call } = await staffApp("support");
    const res = await call("POST", "/ops/settings/quote.hold_minutes", {
      value: 45,
      expectedVersion: 1,
      reason: { code: "decided" },
    });
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toMatchObject({
      code: "forbidden",
      details: { capability: "settings.edit" },
    });
    expect((await call("GET", "/ops/audit")).status).toBe(403);
  });

  it("lets demo users join with any role, only in demo mode", async () => {
    expect((await testApp().call("POST", "/ops/demo/join", { role: "finance" })).status).toBe(404);
    const { call } = testApp({ ops: fakeOps(), demo });
    const me = OpsMe.parse(
      await (await call("POST", "/ops/demo/join", { role: "finance" })).json(),
    );
    expect(me.role).toBe("finance");
    const switched = OpsMe.parse(
      await (await call("POST", "/ops/demo/join", { role: "read_only" })).json(),
    );
    expect(switched.capabilities).toEqual(["view"]);
  });
});

describe("settings", () => {
  it("saves a new version with an audit entry", async () => {
    const { call, ops } = await staffApp("finance");
    const res = await call("POST", "/ops/settings/quote.hold_minutes", {
      value: 45,
      expectedVersion: 1,
      reason: { code: "decided", note: "Pilot feedback" },
    });
    expect(res.status).toBe(200);
    const saved = SettingMutation.parse(await res.json());
    expect(saved.item).toMatchObject({ value: 45, version: 2, placeholder: false });
    expect(ops.audit[0]).toMatchObject({ id: saved.auditId, changes: [{ before: 60, after: 45 }] });
  });

  it("rejects bad values, stale versions and switches", async () => {
    const { call } = await staffApp("finance");
    const save = (key: string, value: unknown, expectedVersion = 1) =>
      call("POST", `/ops/settings/${key}`, { value, expectedVersion, reason: { code: "decided" } });
    expect((await save("quote.hold_minutes", "soon")).status).toBe(400);
    expect((await save("quote.hold_minutes", 2)).status).toBe(400);
    expect((await save("quote.hold_minutes", 45)).status).toBe(200);
    expect((await errorOf(await save("quote.hold_minutes", 30, 1))).code).toBe("version_conflict");
    expect((await errorOf(await save("switch.dispatch_paused", true))).code).toBe("use_controls");
  });
});

describe("controls", () => {
  it("checks each switch's own capability", async () => {
    const { call } = await staffApp("ops");
    const flip = (key: string, value: unknown) =>
      call("POST", `/ops/controls/${key}`, { value, expectedVersion: 1, reason: { code: "test" } });
    const paused = ControlMutation.parse(await (await flip("switch.dispatch_paused", true)).json());
    expect(paused.item).toMatchObject({ value: true, enforced: true });
    const denied = await flip("switch.payouts_paused", true);
    expect(await errorOf(denied)).toMatchObject({
      code: "forbidden",
      details: { capability: "controls.payouts" },
    });
  });

  it("pausing sign-ups blocks new businesses", async () => {
    const { call } = await staffApp("super_admin");
    expect(
      (
        await call("POST", "/ops/controls/switch.signups_paused", {
          value: true,
          expectedVersion: 1,
          reason: { code: "incident" },
        })
      ).status,
    ).toBe(200);
    const res = await call("POST", "/businesses", { name: "New Co" });
    expect(res.status).toBe(503);
    expect((await errorOf(res)).code).toBe("signups_paused");
  });
});
