import type { ApiError } from "@wokka/contracts";
import { DomainError } from "@wokka/core";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const notFound = (what: string) => new HttpError(404, "not_found", `${what} not found.`);

/** Turns any thrown error into the shared ApiError envelope. */
export function errorResponse(err: unknown, c: Context) {
  const body = (code: string, message: string, details?: unknown): ApiError => ({
    error: details === undefined ? { code, message } : { code, message, details },
  });
  if (err instanceof HttpError) {
    return c.json(body(err.code, err.message, err.details), err.status);
  }
  if (err instanceof DomainError) {
    return c.json(body(err.code, err.message, err.details), 422);
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return c.json(body("invalid_request", "Some fields are missing or invalid.", details), 400);
  }
  console.error(err);
  return c.json(body("internal", "Something went wrong."), 500);
}
