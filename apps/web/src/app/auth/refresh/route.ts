import { type NextRequest, NextResponse } from "next/server";
import { readSession, refresh, safeNext } from "@/lib/session.server";

/** Renews the session for server-rendered pages (which can't set cookies), then goes back. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const session = await readSession();
  const token = session ? await refresh(session.refreshToken) : null;
  const target = token ? next : `/login?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(new URL(target, request.url));
}
