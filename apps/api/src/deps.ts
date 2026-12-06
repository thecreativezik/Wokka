import { loadConfig } from "./config";
import { createSupabaseJobsStore } from "./store/jobs";
import { createSupabaseSitesStore } from "./store/sites";
import { createSupabaseAuthStore, createSupabaseDataStore } from "./store/supabase";
import type { Deps } from "./store/types";

/** Real dependencies from the environment. Throws a readable error when config is missing. */
export function depsFromEnv(): Deps {
  const config = loadConfig();
  const db = {
    url: config.SUPABASE_URL,
    publishableKey: config.SUPABASE_PUBLISHABLE_KEY,
    secretKey: config.SUPABASE_SECRET_KEY,
  };
  return {
    auth: createSupabaseAuthStore(db),
    data: createSupabaseDataStore(db),
    sites: createSupabaseSitesStore(db),
    jobs: createSupabaseJobsStore(db),
    now: () => new Date(),
    webOrigins: config.WEB_ORIGIN.split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    checkResponses: config.NODE_ENV !== "production",
  };
}
