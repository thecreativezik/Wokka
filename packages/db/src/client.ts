import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type Db = SupabaseClient<Database>;

export interface DbConfig {
  url: string;
  publishableKey: string;
  secretKey: string;
}

const serverAuth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/**
 * Bypasses RLS. For webhooks, the job queue and writes that involve money or job status.
 * Never use it to answer a dashboard read on a user's behalf.
 */
export function createServiceClient(config: DbConfig): Db {
  return createClient<Database>(config.url, config.secretKey, { auth: serverAuth });
}

/** Acts as the logged-in user, so RLS applies. Use for dashboard reads. */
export function createUserClient(config: DbConfig, accessToken: string): Db {
  return createClient<Database>(config.url, config.publishableKey, {
    auth: serverAuth,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

/** Unauthenticated client for auth calls (OTP send/verify, refresh) and public reads. */
export function createAnonClient(config: DbConfig): Db {
  return createClient<Database>(config.url, config.publishableKey, { auth: serverAuth });
}
