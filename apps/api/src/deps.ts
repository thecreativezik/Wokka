import { demoModeEnabled, loadConfig, paymentProvider } from "./config";
import { createDemoAuthStore } from "./demo/auth";
import { createDemoGateway } from "./demo/gateway";
import {
  createDemoSettings,
  DEMO_APPROVE_AFTER_SECONDS,
  DEMO_FAILING_PHONE,
  DEMO_OTP_CODE,
} from "./demo/setup";
import { liveSettings } from "./ops/live-settings";
import type { PaymentGateway } from "./payments/gateway";
import { createPaystackGateway } from "./payments/paystack";
import { createSupabaseJobsStore } from "./store/jobs";
import { createSupabaseLifecycleStore } from "./store/lifecycle";
import { createSupabaseOpsStore } from "./store/ops";
import { createOpsAreasReader } from "./store/ops-areas";
import { createOpsJobActions } from "./store/ops-job-actions";
import { createOpsJobsReader } from "./store/ops-jobs";
import { createSupabasePaymentsStore } from "./store/payments";
import { createSupabaseSitesStore } from "./store/sites";
import { createSupabaseAuthStore, createSupabaseDataStore } from "./store/supabase";
import type { Deps } from "./store/types";

/** Real dependencies from the environment. Throws a readable error when config is missing. */
export function depsFromEnv(): Deps {
  const config = loadConfig();
  const demoMode = demoModeEnabled(config);
  const db = {
    url: config.SUPABASE_URL,
    publishableKey: config.SUPABASE_PUBLISHABLE_KEY,
    secretKey: config.SUPABASE_SECRET_KEY,
  };
  const now = () => new Date();
  const payments = createSupabasePaymentsStore(db);
  const ops = createSupabaseOpsStore(db);
  const realAuth = createSupabaseAuthStore(db);

  let gateway: PaymentGateway | null = null;
  const provider = paymentProvider(config, demoMode);
  if (provider === "paystack" && config.PAYSTACK_SECRET_KEY) {
    gateway = createPaystackGateway({
      secretKey: config.PAYSTACK_SECRET_KEY,
      webhookSecret: config.PAYSTACK_WEBHOOK_SECRET,
    });
  } else if (provider === "demo") {
    gateway = createDemoGateway({
      now,
      approveAfterSeconds: DEMO_APPROVE_AFTER_SECONDS,
      failingLocalPhone: `0${DEMO_FAILING_PHONE.slice(4)}`,
      otpCode: DEMO_OTP_CODE,
      lookup: (reference) => payments.getByReference(reference),
    });
  }

  const base: Omit<Deps, "demo"> = {
    auth: demoMode ? createDemoAuthStore(db, realAuth, DEMO_OTP_CODE) : realAuth,
    data: createSupabaseDataStore(db),
    sites: createSupabaseSitesStore(db),
    jobs: createSupabaseJobsStore(db, {
      autoConfirmHours: async () => (await liveSettings({ ops })).autoConfirmHours,
    }),
    payments,
    lifecycle: createSupabaseLifecycleStore(db),
    ops,
    opsJobs: createOpsJobsReader(db),
    opsActions: createOpsJobActions(db),
    opsAreas: createOpsAreasReader(db),
    gateway,
    paymentEmailDomain: config.PAYMENT_EMAIL_DOMAIN,
    now,
    webOrigins: config.WEB_ORIGIN.split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    checkResponses: config.NODE_ENV !== "production",
  };
  const deps: Deps = { ...base, demo: demoMode ? createDemoSettings(db, base) : null };
  if (demoMode)
    console.warn(
      "api: DEMO MODE — any Ghana number logs in with code 123456; payments are simulated.",
    );
  return deps;
}
