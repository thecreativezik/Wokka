import "server-only";
import { ApiError, type RouteName, type Routes, routes } from "@wokka/contracts";
import { ApiFailure, type Input, type Output } from "./types";

export { ApiFailure };

/**
 * Typed client for apps/api, built from the shared route table. Server only: staff access tokens
 * never reach the browser. Browser code goes through /bff/<route>, which lands here.
 */
const BASE = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8787"
).replace(/\/$/, "");

export async function api<N extends RouteName>(
  name: N,
  input: Input<N> = {},
  token?: string,
  init: { idempotencyKey?: string } = {},
): Promise<Output<N>> {
  const def: Routes[RouteName] = routes[name];
  if (!def.live)
    throw new ApiFailure(501, "not_built", "This part of the console isn't connected yet.");

  const params = (input.params ?? {}) as Record<string, unknown>;
  const path = def.path.replace(/:(\w+)/g, (_, key: string) =>
    encodeURIComponent(String(params[key])),
  );
  const url = new URL(BASE + path);
  for (const [key, value] of Object.entries((input.query ?? {}) as Record<string, unknown>)) {
    if (value === undefined || value === null || value === "") continue;
    for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(v));
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: def.method,
      headers: {
        ...(input.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init.idempotencyKey ? { "idempotency-key": init.idempotencyKey } : {}),
      },
      body: input.body !== undefined ? JSON.stringify(input.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiFailure(503, "api_unreachable", "We couldn't reach the Wokka API. Is it running?");
  }

  if (!res.ok) {
    const parsed = ApiError.safeParse(await res.json().catch(() => null));
    if (parsed.success)
      throw new ApiFailure(
        res.status,
        parsed.data.error.code,
        parsed.data.error.message,
        parsed.data.error.details,
      );
    throw new ApiFailure(res.status, "unexpected", "Something went wrong on our side. Try again.");
  }
  if (res.status === 204) return undefined as Output<N>;
  return def.response.parse(await res.json()) as Output<N>;
}
