import { loadConfig } from "./config";
import { createPaystackGateway } from "./payments/paystack";
import { createSupabaseJobsStore } from "./store/jobs";
import { createSupabasePaymentsStore } from "./store/payments";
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
    payments: createSupabasePaymentsStore(db),
    gateway: config.PAYSTACK_SECRET_KEY
      ? createPaystackGateway({
          secretKey: config.PAYSTACK_SECRET_KEY,
          webhookSecret: config.PAYSTACK_WEBHOOK_SECRET,
        })
      : null,
    paymentEmailDomain: config.PAYMENT_EMAIL_DOMAIN,
    now: () => new Date(),
    webOrigins: config.WEB_ORIGIN.split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    checkResponses: config.NODE_ENV !== "production",
  };
}
