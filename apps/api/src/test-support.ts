import { ApiError, type MeResponse, type Session } from "@wokka/contracts";
import type { RateCardSnapshot } from "@wokka/core";
import { createApp } from "./app";
import { HttpError } from "./errors";
import type { AuthStore, DataStore, Deps, SiteRef } from "./store/types";

export const NOW = new Date("2026-12-07T08:00:00Z");

export const ids = {
  user: "11111111-1111-4111-8111-111111111111",
  card: "22222222-2222-4222-8222-222222222222",
  osu: "33333333-3333-4333-8333-333333333333",
  tema: "33333333-3333-4333-8333-333333333334",
  clean: "44444444-4444-4444-8444-444444444444",
  room: "55555555-5555-4555-8555-555555555555",
  roomOsu: "55555555-5555-4555-8555-555555555556",
  fridge: "55555555-5555-4555-8555-555555555557",
  site: "66666666-6666-4666-8666-666666666666",
  siteNoZone: "66666666-6666-4666-8666-666666666667",
  business: "77777777-7777-4777-8777-777777777777",
};

export const card: RateCardSnapshot = {
  rateCardId: ids.card,
  zones: [
    { id: ids.osu, code: "osu", name: "Osu", enabled: true },
    { id: ids.tema, code: "tema", name: "Tema", enabled: false },
  ],
  categories: [
    {
      id: ids.clean,
      code: "cleaning_regular",
      name: "Regular cleaning",
      description: null,
      enabled: true,
      pricingModel: "rate_card",
      sortOrder: 10,
    },
  ],
  items: [
    {
      id: ids.room,
      categoryId: ids.clean,
      code: "standard_room",
      name: "Standard clean, per room",
      description: null,
      unit: "per_room",
      unitPricePesewas: 6000,
      minQuantity: 1,
      maxQuantity: 12,
      quantityStep: 1,
      isAddon: false,
      zoneId: null,
      sortOrder: 10,
    },
    {
      id: ids.roomOsu,
      categoryId: ids.clean,
      code: "standard_room",
      name: "Standard clean, per room",
      description: null,
      unit: "per_room",
      unitPricePesewas: 6500,
      minQuantity: 1,
      maxQuantity: 12,
      quantityStep: 1,
      isAddon: false,
      zoneId: ids.osu,
      sortOrder: 10,
    },
    {
      id: ids.fridge,
      categoryId: ids.clean,
      code: "addon_fridge",
      name: "Inside the fridge",
      description: null,
      unit: "per_item",
      unitPricePesewas: 4000,
      minQuantity: 1,
      maxQuantity: 3,
      quantityStep: 1,
      isAddon: true,
      zoneId: null,
      sortOrder: 40,
    },
  ],
};

const session: Session = {
  accessToken: "good-token",
  refreshToken: "refresh-1",
  expiresAt: "2026-12-07T09:00:00.000Z",
};

export function fakeDeps(overrides: Partial<Deps> = {}) {
  let fullName: string | null = null;
  const sites: Record<string, SiteRef> = {
    [ids.site]: { id: ids.site, businessId: ids.business, zoneId: ids.osu },
    [ids.siteNoZone]: { id: ids.siteNoZone, businessId: ids.business, zoneId: null },
  };
  const auth: AuthStore = {
    async requestOtp(phone) {
      if (phone === "+233200000099")
        throw new HttpError(429, "otp_rate_limited", "Too many codes.");
    },
    async verifyOtp(_phone, code) {
      if (code !== "123456") throw new HttpError(401, "invalid_code", "Wrong code.");
      return session;
    },
    async refresh(token) {
      if (token !== "refresh-1") throw new HttpError(401, "invalid_refresh_token", "Log in again.");
      return session;
    },
    async verifyAccessToken(token) {
      return token === "good-token" ? ids.user : null;
    },
  };
  const data: DataStore = {
    async loadRateCard() {
      return card;
    },
    async getMe(): Promise<MeResponse> {
      return {
        user: { id: ids.user, phone: "+233200000002", fullName, photoUrl: null, isOps: false },
        businesses: [{ id: ids.business, name: "Osu Short Lets", role: "owner" }],
        agencies: [],
        tasker: null,
      };
    },
    async updateMe(_user, body) {
      if (body.fullName !== undefined) fullName = body.fullName;
    },
    async getSite(_user, siteId) {
      return sites[siteId] ?? null;
    },
  };
  const deps: Deps = {
    auth,
    data,
    now: () => NOW,
    webOrigins: ["http://localhost:3000"],
    checkResponses: true,
    ...overrides,
  };
  return deps;
}

export function testApp(overrides: Partial<Deps> = {}) {
  const app = createApp(fakeDeps(overrides));
  const call = (
    method: string,
    path: string,
    body?: unknown,
    token: string | null = "good-token",
  ) =>
    app.request(path, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { app, call };
}

/** The `error` object of an ApiError response. */
export async function errorOf(res: Response) {
  return ApiError.parse(await res.json()).error;
}
