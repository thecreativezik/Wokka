"use server";
import { redirect } from "next/navigation";
import { ApiFailure, api } from "@/lib/api.server";
import { clearSession, saveSession, tokenForAction } from "@/lib/session.server";

export type Result = { ok: true; twoFactorDone?: boolean } | { ok: false; error: string };

const fail = (e: unknown): Result => ({
  ok: false,
  error: e instanceof ApiFailure ? e.message : "Something went wrong. Try again.",
});

/** Accepts 024 123 4567, 233241234567 or +233241234567. */
function normalise(raw: string) {
  const d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (d.startsWith("233")) return `+${d}`;
  if (d.startsWith("0")) return `+233${d.slice(1)}`;
  return `+233${d}`;
}

export async function sendCode(phone: string): Promise<Result> {
  try {
    await api("requestOtp", { body: { phone: normalise(phone) } });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function checkCode(phone: string, code: string): Promise<Result> {
  try {
    const session = await api("verifyOtp", {
      body: { phone: normalise(phone), code: code.trim() },
    });
    await saveSession(session);
    let me: Awaited<ReturnType<typeof api<"opsMe">>>;
    try {
      me = await api("opsMe", {}, session.accessToken);
    } catch (e) {
      if (!(e instanceof ApiFailure) || e.code !== "not_staff") throw e;
      // Demo mode only: the first person in becomes super admin so the console can be tried.
      const config = await api("config");
      if (!config.demoMode) {
        await clearSession();
        return {
          ok: false,
          error: "This console is for Wokka staff. Ask a super admin for an invite.",
        };
      }
      me = await api("opsDemoJoin", { body: { role: "super_admin" } }, session.accessToken);
    }
    return { ok: true, twoFactorDone: me.twoFactor.verified };
  } catch (e) {
    return fail(e);
  }
}

export async function checkTwoFactor(code: string): Promise<Result> {
  const token = await tokenForAction();
  if (!token) return { ok: false, error: "Your session ended. Start again." };
  try {
    await api("opsTwoFactor", { body: { code: code.trim() } }, token);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function logout() {
  await clearSession();
  redirect("/login");
}
