import type { RouteName } from "@wokka/contracts";
import { ApiFailure, type Input, type Output } from "./types";

/**
 * Browser-side call to a console route. It goes to /bff/<name>, which attaches the staff session
 * on the server and forwards to apps/api, so tokens never live in the browser.
 */
export async function call<N extends RouteName>(
  name: N,
  input: Input<N> = {},
  opts: { idempotencyKey?: string } = {},
): Promise<Output<N>> {
  let res: Response;
  try {
    res = await fetch(`/bff/${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(opts.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}),
      },
      body: JSON.stringify(input),
      cache: "no-store",
    });
  } catch {
    throw new ApiFailure(503, "offline", "You're offline. Check your connection.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const e = json?.error;
    if (res.status === 401 && e?.code !== "two_factor_required") {
      window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    }
    throw new ApiFailure(
      res.status,
      e?.code ?? "unexpected",
      e?.message ?? "Something went wrong.",
    );
  }
  return json as Output<N>;
}

export { ApiFailure };
