// Local dev server. On Vercel, src/index.ts is used instead.
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { depsFromEnv } from "./deps";

const port = Number(process.env.API_PORT ?? 8787);
const app = createApp(depsFromEnv());

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`api listening on http://localhost:${info.port}`);
});
