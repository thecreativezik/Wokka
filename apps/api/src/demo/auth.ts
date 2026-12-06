import { createHmac } from "node:crypto";
import { createAnonClient, createServiceClient, type DbConfig } from "@wokka/db";
import { HttpError } from "../errors";
import type { AuthStore } from "../store/types";

/**
 * Demo login: any Ghana number with the demo code. No SMS or WhatsApp is sent. The user is
 * created on first login and signed in with a password derived from the server secret, which
 * never leaves the API. Refresh and token checks go to the real store.
 */
export function createDemoAuthStore(config: DbConfig, real: AuthStore, otpCode: string): AuthStore {
  const admin = createServiceClient(config);
  const passwordFor = (phone: string) =>
    createHmac("sha256", config.secretKey).update(`demo-login:${phone}`).digest("hex");

  const assertGhana = (phone: string) => {
    if (!/^\+233\d{9}$/.test(phone)) {
      throw new HttpError(
        422,
        "unsupported_phone",
        "Demo login works with Ghana numbers (+233...).",
      );
    }
  };

  async function signIn(phone: string) {
    return createAnonClient(config).auth.signInWithPassword({
      phone,
      password: passwordFor(phone),
    });
  }

  return {
    async requestOtp(phone) {
      assertGhana(phone);
    },

    async verifyOtp(phone, code) {
      assertGhana(phone);
      if (code !== otpCode) {
        throw new HttpError(
          401,
          "invalid_code",
          `That code is wrong. In demo mode it's ${otpCode}.`,
        );
      }
      let result = await signIn(phone);
      if (result.error || !result.data.session) {
        const existing = await admin.from("profiles").select("id").eq("phone", phone).maybeSingle();
        if (existing.error) throw new Error(`database: ${existing.error.message}`);
        const set = existing.data
          ? await admin.auth.admin.updateUserById(existing.data.id, {
              password: passwordFor(phone),
            })
          : await admin.auth.admin.createUser({
              phone,
              password: passwordFor(phone),
              phone_confirm: true,
            });
        if (set.error) throw new Error(`demo login: ${set.error.message}`);
        result = await signIn(phone);
      }
      const session = result.data.session;
      if (result.error || !session)
        throw new Error(`demo login: ${result.error?.message ?? "no session"}`);
      return {
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        expiresAt: new Date((session.expires_at ?? Date.now() / 1000 + 3600) * 1000).toISOString(),
      };
    },

    refresh: (token) => real.refresh(token),
    verifyAccessToken: (token) => real.verifyAccessToken(token),
  };
}
