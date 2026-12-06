import "server-only";
import { randomUUID } from "node:crypto";
import {
  ApiError,
  type JobDetail,
  type JobStatus,
  type RouteName,
  type Routes,
  routes,
} from "@wokka/contracts";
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

  const data = def.response.parse(await res.json()) as Output<N>;
  return withOverlay(name, input, data);
}

/* ───────────── Mocks for routes that aren't live yet ─────────────
 * Kept in memory on this server so the dashboard behaves end to end in development: paying,
 * confirming or reporting a job changes what later reads of that job show. Each mock disappears
 * as soon as the backend flips the route's `live` flag.
 */

type Overlay = Partial<Pick<JobDetail, "status" | "rating" | "incidents">>;
const store = globalThis as unknown as { __wokkaOverlay?: Map<string, Overlay> };
if (!store.__wokkaOverlay) store.__wokkaOverlay = new Map();
const overlay = store.__wokkaOverlay;

function patch<T extends { id: string; status: JobStatus }>(job: T): T {
  const o = overlay.get(job.id);
  return o ? { ...job, ...o } : job;
}

function withOverlay<N extends RouteName>(name: N, input: Input<N>, data: Output<N>): Output<N> {
  if (!overlay.size) return data;
  if (name === "getJob" || name === "createJob" || name === "cancelJob")
    return patch(data as JobDetail) as Output<N>;
  if (name === "listJobs") {
    const list = data as Output<"listJobs">;
    const wanted = (input.query as { status?: JobStatus | JobStatus[] } | undefined)?.status;
    const statuses = wanted ? (Array.isArray(wanted) ? wanted : [wanted]) : null;
    const items = list.items.map(patch).filter((j) => !statuses || statuses.includes(j.status));
    return { ...list, items } as Output<N>;
  }
  return data;
}

async function mock(name: RouteName, input: Input<RouteName>, token?: string): Promise<unknown> {
  const jobId = (input.params as { jobId?: string } | undefined)?.jobId ?? "";
  const now = new Date().toISOString();
  await new Promise((r) => setTimeout(r, 600));

  if (name === "confirmJob") {
    const body = input.body as unknown as { rating: number; comment?: string };
    overlay.set(jobId, {
      ...overlay.get(jobId),
      status: "confirmed",
      rating: { score: body.rating, comment: body.comment ?? null, at: now },
    });
    return api("getJob", { params: { jobId } }, token);
  }
  if (name === "reportIssue") {
    const body = input.body as unknown as {
      kind?: "quality" | "damage" | "theft" | "other";
      description: string;
    };
    const current = await api("getJob", { params: { jobId } }, token);
    overlay.set(jobId, {
      ...overlay.get(jobId),
      status: "disputed",
      incidents: [
        ...current.incidents,
        {
          id: randomUUID(),
          kind: body.kind ?? "quality",
          status: "open",
          description: body.description,
          outcome: null,
          createdAt: now,
          resolvedAt: null,
        },
      ],
    });
    return api("getJob", { params: { jobId } }, token);
  }
  throw new ApiFailure(501, "not_built", `${name} isn't available yet.`);
}

/** Development only: treat a job as paid on this server (see simulatePayment). */
export function simulatePaid(jobId: string) {
  overlay.set(jobId, { ...overlay.get(jobId), status: "paid" });
}
