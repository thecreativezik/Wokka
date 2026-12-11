import type { MeResponse, Session } from "@wokka/contracts";
import type { RateCardSnapshot } from "@wokka/core";
import { createAnonClient, createUserClient, type DbConfig } from "@wokka/db";
import { HttpError } from "../errors";
import type { AuthStore, AuthUser, DataStore, SiteRef } from "./types";

function toSession(s: {
  access_token: string;
  refresh_token: string;
  expires_at?: number | undefined;
}): Session {
  const expiresAt = s.expires_at ? new Date(s.expires_at * 1000) : new Date(Date.now() + 3600_000);
  return {
    accessToken: s.access_token,
    refreshToken: s.refresh_token,
    expiresAt: expiresAt.toISOString(),
  };
}

function dbError(error: { message: string }): never {
  throw new Error(`database: ${error.message}`);
}

export function createSupabaseAuthStore(config: DbConfig): AuthStore {
  // Used only for token verification (it caches the JWKS). Sign-in calls get a fresh client so
  // a session can never leak between requests.
  const verifier = createAnonClient(config);

  return {
    async requestOtp(phone) {
      const { error } = await createAnonClient(config).auth.signInWithOtp({ phone });
      if (!error) return;
      throw otpError(error);
    },

    async verifyOtp(phone, code) {
      const { data, error } = await createAnonClient(config).auth.verifyOtp({
        phone,
        token: code,
        type: "sms",
      });
      if (error || !data.session) {
        if (error?.status === 429) throw otpError(error);
        throw new HttpError(
          401,
          "invalid_code",
          "That code is wrong or has expired. Request a new one.",
        );
      }
      return toSession(data.session);
    },

    async refresh(refreshToken) {
      const { data, error } = await createAnonClient(config).auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (error || !data.session) {
        throw new HttpError(401, "invalid_refresh_token", "Your session has ended. Log in again.");
      }
      return toSession(data.session);
    },

    async verifyAccessToken(token) {
      const { data, error } = await verifier.auth.getClaims(token);
      if (error || !data || typeof data.claims.sub !== "string") return null;
      const claims = data.claims as { sub: string; session_id?: unknown; aal?: unknown };
      return {
        userId: claims.sub,
        sessionId: typeof claims.session_id === "string" ? claims.session_id : null,
        aal: typeof claims.aal === "string" ? claims.aal : null,
      };
    },
  };
}

/** The fields we read from supabase-js AuthError. */
interface AuthErrorLike {
  message: string;
  status?: number | undefined;
  code?: string | undefined;
}

function otpError(error: AuthErrorLike): HttpError {
  if (error.status === 429) {
    return new HttpError(
      429,
      "otp_rate_limited",
      "Too many codes requested. Wait a minute and try again.",
    );
  }
  if (error.code === "phone_provider_disabled" || error.code === "sms_send_failed") {
    return new HttpError(503, "login_unavailable", "Phone login isn't available right now.");
  }
  return new HttpError(400, "otp_failed", error.message);
}

export function createSupabaseDataStore(config: DbConfig): DataStore {
  const anon = createAnonClient(config);

  return {
    async loadRateCard(): Promise<RateCardSnapshot> {
      const [card, zones, categories] = await Promise.all([
        anon.from("rate_cards").select("id").eq("status", "active").maybeSingle(),
        anon.from("zones").select("id, code, name, enabled, sort_order").order("sort_order"),
        anon
          .from("service_categories")
          .select("id, code, name, description, enabled, pricing_model, sort_order")
          .order("sort_order"),
      ]);
      if (card.error) dbError(card.error);
      if (zones.error) dbError(zones.error);
      if (categories.error) dbError(categories.error);
      if (!card.data)
        throw new HttpError(503, "no_rate_card", "Prices aren't available right now.");

      const items = await anon
        .from("rate_items")
        .select(
          "id, category_id, code, name, description, unit, unit_price_pesewas, min_quantity, max_quantity, quantity_step, is_addon, zone_id, sort_order",
        )
        .eq("rate_card_id", card.data.id);
      if (items.error) dbError(items.error);

      return {
        rateCardId: card.data.id,
        zones: zones.data.map((z) => ({
          id: z.id,
          code: z.code,
          name: z.name,
          enabled: z.enabled,
        })),
        categories: categories.data.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          description: c.description,
          enabled: c.enabled,
          pricingModel: c.pricing_model,
          sortOrder: c.sort_order,
        })),
        items: items.data.map((i) => ({
          id: i.id,
          categoryId: i.category_id,
          code: i.code,
          name: i.name,
          description: i.description,
          unit: i.unit,
          unitPricePesewas: i.unit_price_pesewas,
          minQuantity: Number(i.min_quantity),
          maxQuantity: i.max_quantity === null ? null : Number(i.max_quantity),
          quantityStep: Number(i.quantity_step),
          isAddon: i.is_addon,
          zoneId: i.zone_id,
          sortOrder: i.sort_order,
        })),
      };
    },

    async getMe(user: AuthUser): Promise<MeResponse> {
      const db = createUserClient(config, user.accessToken);
      const [profile, businesses, agencies, tasker] = await Promise.all([
        db
          .from("profiles")
          .select("id, phone, full_name, photo_url, is_ops")
          .eq("id", user.id)
          .single(),
        db.from("business_members").select("role, businesses(id, name)").eq("user_id", user.id),
        db.from("agency_members").select("role, agencies(id, name)").eq("user_id", user.id),
        db.from("taskers").select("id, status").eq("user_id", user.id).maybeSingle(),
      ]);
      if (profile.error) dbError(profile.error);
      if (businesses.error) dbError(businesses.error);
      if (agencies.error) dbError(agencies.error);
      if (tasker.error) dbError(tasker.error);

      return {
        user: {
          id: profile.data.id,
          phone: profile.data.phone,
          fullName: profile.data.full_name,
          photoUrl: profile.data.photo_url,
          isOps: profile.data.is_ops,
        },
        businesses: businesses.data.flatMap((m) =>
          m.businesses ? [{ id: m.businesses.id, name: m.businesses.name, role: m.role }] : [],
        ),
        agencies: agencies.data.flatMap((m) =>
          m.agencies ? [{ id: m.agencies.id, name: m.agencies.name, role: m.role }] : [],
        ),
        tasker: tasker.data ? { id: tasker.data.id, status: tasker.data.status } : null,
      };
    },

    async updateMe(user, body) {
      if (body.fullName === undefined) return;
      const { error } = await createUserClient(config, user.accessToken)
        .from("profiles")
        .update({ full_name: body.fullName })
        .eq("id", user.id);
      if (error) dbError(error);
    },

    async createBusiness(user, body) {
      const { data, error } = await createUserClient(config, user.accessToken)
        .from("businesses")
        .insert({ name: body.name, phone: body.phone ?? null, created_by: user.id })
        .select("id, name")
        .single();
      if (error) dbError(error);
      return { id: data.id, name: data.name, role: "owner" as const };
    },

    async getSite(user, siteId): Promise<SiteRef | null> {
      const { data, error } = await createUserClient(config, user.accessToken)
        .from("sites")
        .select("id, business_id, zone_id")
        .eq("id", siteId)
        .is("archived_at", null)
        .maybeSingle();
      if (error) dbError(error);
      return data ? { id: data.id, businessId: data.business_id, zoneId: data.zone_id } : null;
    },
  };
}
