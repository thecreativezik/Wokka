import { z } from "zod";

const Env = z.object({
  NODE_ENV: z.string().default("development"),
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
  SUPABASE_URL: z.url({
    message: "SUPABASE_URL is missing. Use the Paradev Run button or apps/api/.env.local.",
  }),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1, "SUPABASE_PUBLISHABLE_KEY is missing."),
  SUPABASE_SECRET_KEY: z.string().min(1, "SUPABASE_SECRET_KEY is missing."),
  /** Optional: without it, pay endpoints answer 503 payments_unavailable. */
  PAYSTACK_SECRET_KEY: z.string().startsWith("sk_").optional(),
  /** Optional whsec_ secret for Paystack's timestamped webhook signature. */
  PAYSTACK_WEBHOOK_SECRET: z.string().optional(),
  /** Paystack needs an email per customer; we don't collect them, so we send <phone>@this. */
  PAYMENT_EMAIL_DOMAIN: z.string().default("customers.wokka.invalid"),
  /** "1" or "0". Defaults on outside production. Refused in production. */
  DEMO_MODE: z.enum(["0", "1"]).optional(),
  /** "1": in demo mode, still send payments to Paystack (test keys). Otherwise demo pays are simulated. */
  DEMO_REAL_PAYMENTS: z.enum(["0", "1"]).optional(),
  /** Set by Vercel: "production" | "preview" | "development". */
  VERCEL_ENV: z.string().optional(),
});

export type Config = z.infer<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.message}`).join("\n");
    throw new Error(`apps/api is misconfigured:\n${problems}`);
  }
  return parsed.data;
}

export function isProduction(config: Pick<Config, "NODE_ENV" | "VERCEL_ENV">): boolean {
  return config.NODE_ENV === "production" || config.VERCEL_ENV === "production";
}

/**
 * Demo mode: fake login, fake payments, lifecycle controls, seed data. On by default in local
 * development, off when DEMO_MODE=0, and impossible in production: asking for it there stops
 * the API from starting rather than silently running a production API with a fake login.
 */
export function demoModeEnabled(
  config: Pick<Config, "NODE_ENV" | "VERCEL_ENV" | "DEMO_MODE">,
): boolean {
  if (isProduction(config)) {
    if (config.DEMO_MODE === "1") throw new Error("DEMO_MODE=1 is not allowed in production.");
    return false;
  }
  return config.DEMO_MODE !== "0";
}

/**
 * Which payment provider to use. Demo mode simulates payments even when a Paystack key is
 * present (a key in .env.local shouldn't silently turn the demo into real charges), unless
 * DEMO_REAL_PAYMENTS=1 asks for Paystack test calls explicitly.
 */
export function paymentProvider(
  config: Pick<Config, "PAYSTACK_SECRET_KEY" | "DEMO_REAL_PAYMENTS">,
  demoMode: boolean,
): "paystack" | "demo" | "none" {
  if (demoMode && config.DEMO_REAL_PAYMENTS !== "1") return "demo";
  return config.PAYSTACK_SECRET_KEY ? "paystack" : "none";
}
