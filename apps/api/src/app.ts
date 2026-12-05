import type { HealthResponse } from "@wokka/contracts";
import { Hono } from "hono";
import { cors } from "hono/cors";

export const app = new Hono();

const webOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use("*", cors({ origin: webOrigins, credentials: true }));

app.get("/health", (c) =>
  c.json({
    status: "ok",
    service: "api",
    time: new Date().toISOString(),
  } satisfies HealthResponse),
);

app.notFound((c) => c.json({ error: { code: "not_found", message: "Route not found" } }, 404));

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: { code: "internal", message: "Something went wrong" } }, 500);
});

export type App = typeof app;
