import { type RouteName, routes } from "@wokka/contracts";
import { type NextRequest, NextResponse } from "next/server";
import { ApiFailure, api } from "@/lib/api.server";
import { tokenForAction } from "@/lib/session.server";

/**
 * The browser's door to the console API. Only staff routes are reachable, the call must come from
 * this origin, and the staff session is attached here so tokens stay in httpOnly cookies.
 */
const ALLOWED = new Set<string>(
  Object.entries(routes)
    .filter(([name, def]) => def.auth === "staff" && name !== "opsDemoSeed")
    .map(([name]) => name),
);

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export async function POST(request: NextRequest, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  if (!ALLOWED.has(name)) return fail(404, "not_found", "No such console route.");
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return fail(403, "bad_origin", "Wrong origin.");

  const token = await tokenForAction();
  if (!token) return fail(401, "unauthorized", "Log in to continue.");

  const input = await request.json().catch(() => ({}));
  const key = request.headers.get("idempotency-key") ?? undefined;
  try {
    const out = await api(name as RouteName, input ?? {}, token, { idempotencyKey: key });
    return NextResponse.json(out ?? null);
  } catch (e) {
    if (e instanceof ApiFailure)
      return NextResponse.json(
        { error: { code: e.code, message: e.message, details: e.details } },
        { status: e.status },
      );
    return fail(500, "unexpected", "Something went wrong on our side.");
  }
}
