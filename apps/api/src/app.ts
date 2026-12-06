import { type HealthResponse, routes } from "@wokka/contracts";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { errorResponse } from "./errors";
import { mount } from "./http";
import { registerAuthRoutes } from "./routes/auth";
import { registerCatalogueRoutes } from "./routes/catalogue";
import { registerJobRoutes } from "./routes/jobs";
import { registerPaymentRoutes } from "./routes/payments";
import { registerSiteRoutes } from "./routes/sites";
import type { Deps } from "./store/types";

export function createApp(deps: Deps) {
  const app = new Hono();

  app.use("*", cors({ origin: deps.webOrigins, credentials: true }));

  mount(
    app,
    deps,
    routes.health,
    async () =>
      ({
        status: "ok",
        service: "api",
        time: deps.now().toISOString(),
      }) satisfies HealthResponse,
  );

  registerAuthRoutes(app, deps);
  registerCatalogueRoutes(app, deps);
  registerSiteRoutes(app, deps);
  registerJobRoutes(app, deps);
  registerPaymentRoutes(app, deps);

  app.notFound((c) => c.json({ error: { code: "not_found", message: "Route not found" } }, 404));
  app.onError(errorResponse);

  return app;
}

export type App = ReturnType<typeof createApp>;
