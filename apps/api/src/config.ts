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
