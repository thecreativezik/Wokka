// Vercel entry point: Vercel detects a Hono app exported as default from src/index.ts.
import { createApp } from "./app";
import { depsFromEnv } from "./deps";

export default createApp(depsFromEnv());
