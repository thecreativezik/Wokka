// Local dev server. On Vercel, src/index.ts is used instead.
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { depsFromEnv } from "./deps";

// Local secrets (e.g. PAYSTACK_SECRET_KEY) from apps/api/.env.local. Values already in the
// environment (such as the SUPABASE_* ones the Run button sets) win.
const envFile = new URL("../.env.local", import.meta.url);
if (existsSync(envFile)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(envFile, "utf8")))) {
    process.env[key] ??= value;
  }
}

const port = Number(process.env.API_PORT ?? 8787);
const app = createApp(depsFromEnv());

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`api listening on http://localhost:${info.port}`);
});
