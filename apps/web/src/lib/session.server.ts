import "server-only";
import type { Session } from "@wokka/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiFailure, api } from "./api.server";

const ACCESS = "wk_at";
const REFRESH = "wk_rt";
const EXPIRES = "wk_exp";
const MAX_AGE = 60 * 60 * 24 * 30;
const base = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE,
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
  next?.startsWith("/") && !next.startsWith("//") ? next : "/";

/**
 * Server components can't write cookies, so when the access token is stale they hand off to
 * /auth/refresh, which renews it and comes straight back.
 */
export async function tokenForRender(path: string): Promise<string> {
  const s = await readSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (expiring(s.expiresAt)) redirect(`/auth/refresh?next=${encodeURIComponent(path)}`);
  return s.accessToken;
}

/** Runs an API read for a server component, recovering from a revoked token. */
export async function readFor<T>(path: string, load: (token: string) => Promise<T>): Promise<T> {
  const token = await tokenForRender(path);
  try {
    return await load(token);
  } catch (e) {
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
