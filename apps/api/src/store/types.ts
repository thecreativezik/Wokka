import type { MeResponse, Session, UpdateMeBody } from "@wokka/contracts";
import type { RateCardSnapshot } from "@wokka/core";

/** The logged-in caller. accessToken is passed on so database reads run under RLS. */
export interface AuthUser {
  id: string;
  accessToken: string;
}

export interface AuthStore {
  /** Sends a one-time code. Throws HttpError on rate limits or delivery problems. */
  requestOtp(phone: string): Promise<void>;
  verifyOtp(phone: string, code: string): Promise<Session>;
  refresh(refreshToken: string): Promise<Session>;
  /** Returns the user id for a valid, unexpired access token, else null. */
  verifyAccessToken(token: string): Promise<string | null>;
}

export interface SiteRef {
  id: string;
  businessId: string | null;
  zoneId: string | null;
}

export interface DataStore {
  /** Active rate card with enabled zones and categories (public data). */
  loadRateCard(): Promise<RateCardSnapshot>;
  getMe(user: AuthUser): Promise<MeResponse>;
  updateMe(user: AuthUser, body: UpdateMeBody): Promise<void>;
  /** A site the user can see (RLS), or null. */
  getSite(user: AuthUser, siteId: string): Promise<SiteRef | null>;
}

export interface Deps {
  auth: AuthStore;
  data: DataStore;
  now: () => Date;
  webOrigins: string[];
  /** Validate responses against the contract (on outside production). */
  checkResponses: boolean;
}
