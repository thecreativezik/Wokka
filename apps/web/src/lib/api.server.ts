import "server-only";
import { ApiError, type RouteName, type Routes, routes } from "@wokka/contracts";
import type { z } from "zod";

/**
 * Typed client for apps/api, built from the shared route table. Runs on the server only, so
 * access tokens never reach the browser. Routes the backend hasn't shipped yet (`live: false`)
 * are answered by the mocks at the bottom of this file.
 */

type Field<N extends RouteName, K extends "params" | "query" | "body"> =
  Routes[N] extends Record<K, infer S extends z.ZodType> ? z.input<S> : never;
export type Input<N extends RouteName> = {
  params?: Field<N, "params">;
  query?: Field<N, "query">;
  body?: Field<N, "body">;
};
export type Output<N extends RouteName> = z.output<Routes[N]["response"]>;

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

const BASE = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8787"
).replace(/\/$/, "");

export async function api<N extends RouteName>(
  name: N,
  input: Input<N> = {},
  token?: string,
): Promise<Output<N>> {
  const def: Routes[RouteName] = routes[name];
  if (!def.live) return (await mock(name, input, token)) as Output<N>;

  const params = (input.params ?? {}) as Record<string, unknown>;
  const path = def.path.replace(/:(\w+)/g, (_, key: string) =>
    encodeURIComponent(String(params[key])),
  );
  const url = new URL(BASE + path);
  for (const [key, value] of Object.entries((input.query ?? {}) as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(v));
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: def.method,
      headers: {
        ...(input.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: input.body !== undefined ? JSON.stringify(input.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiFailure(
      503,
      "api_unreachable",
      "We couldn't reach Wokka. Check your connection and try again.",
    );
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
    throw new ApiFailure(
      res.status,
      "unexpected",
      "Something went wrong on our side. Please try again.",
    );
  }
  if (res.status === 204) return undefined as Output<N>;

  return def.response.parse(await res.json()) as Output<N>;
}

/* Routes in the contracts that apps/api hasn't built yet are answered by ./demo.server. */
async function mock(name: RouteName, input: Input<RouteName>, token?: string): Promise<unknown> {
  const { mockRoute } = await import("./demo.server");
  return mockRoute(name, input as Parameters<typeof mockRoute>[1], token, api);
}
