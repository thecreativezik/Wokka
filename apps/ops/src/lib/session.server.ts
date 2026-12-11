import "server-only";
import type { Session } from "@wokka/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiFailure, api } from "./api.server";

// The console's own cookies: separate from the business dashboard's, strict same-site, and shorter.
const ACCESS = "wk_ops_at";
const REFRESH = "wk_ops_rt";
const EXPIRES = "wk_ops_exp";
const base = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 12,
} as const;

export async function saveSession(s: Session) {
  const jar = await cookies();
  jar.set(ACCESS, s.accessToken, base);
  jar.set(REFRESH, s.refreshToken, base);
  jar.set(EXPIRES, s.expiresAt, base);
}

export async function clearSession() {
  const jar = await cookies();
  for (const name of [ACCESS, REFRESH, EXPIRES]) jar.delete(name);
}

export async function readSession() {
  const jar = await cookies();
  const accessToken = jar.get(ACCESS)?.value;
  const refreshToken = jar.get(REFRESH)?.value;
  const expiresAt = jar.get(EXPIRES)?.value;
  return accessToken && refreshToken && expiresAt ? { accessToken, refreshToken, expiresAt } : null;
}

const expiring = (expiresAt: string) => Date.parse(expiresAt) - Date.now() < 30_000;
export const safeNext = (next: string | null | undefined) =>
  next?.startsWith("/") && !next.startsWith("//") ? next : "/jobs";

/** Server components can't write cookies; a stale token hands off to /auth/refresh and back. */
export async function tokenForRender(path: string): Promise<string> {
  const s = await readSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (expiring(s.expiresAt)) redirect(`/auth/refresh?next=${encodeURIComponent(path)}`);
  return s.accessToken;
}

/** Runs an API read for a server component, recovering from a revoked or stale session. */
export async function readFor<T>(path: string, load: (token: string) => Promise<T>): Promise<T> {
  const token = await tokenForRender(path);
  try {
    return await load(token);
  } catch (e) {
    // The API answers a missing second factor with 401 too, so check the code first.
    if (e instanceof ApiFailure && e.code === "two_factor_required")
      redirect(`/login?step=2fa&next=${encodeURIComponent(path)}`);
    if (e instanceof ApiFailure && e.code === "not_staff") redirect("/login?error=not_staff");
    if (e instanceof ApiFailure && e.status === 401)
      redirect(`/auth/refresh?next=${encodeURIComponent(path)}`);
    throw e;
  }
}

/** Server actions and route handlers can write cookies, so they refresh in place. */
export async function tokenForAction(): Promise<string | null> {
  const s = await readSession();
  if (!s) return null;
  if (!expiring(s.expiresAt)) return s.accessToken;
  return refresh(s.refreshToken);
}

export async function refresh(refreshToken: string): Promise<string | null> {
  try {
    const next = await api("refreshSession", { body: { refreshToken } });
    await saveSession(next);
    return next.accessToken;
  } catch {
    await clearSession();
    return null;
  }
}
