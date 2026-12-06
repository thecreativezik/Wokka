import type { CreateSiteBody, Site, UpdateSiteBody } from "@wokka/contracts";
import { createUserClient, type DbConfig, type Tables } from "@wokka/db";
import type { AuthUser, SitesStore } from "./types";

const SITE_COLUMNS =
  "id, business_id, name, address_text, landmark, latitude, longitude, access_notes, created_at, zones(id, code, name)";

type SiteRow = Pick<
  Tables<"sites">,
  | "id"
  | "business_id"
  | "name"
  | "address_text"
  | "landmark"
  | "latitude"
  | "longitude"
  | "access_notes"
  | "created_at"
> & { zones: { id: string; code: string; name: string } | null };

export function toSite(row: SiteRow): Site {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    addressText: row.address_text,
    landmark: row.landmark,
    latitude: row.latitude === null ? null : Number(row.latitude),
    longitude: row.longitude === null ? null : Number(row.longitude),
    zone: row.zones,
    accessNotes: row.access_notes,
    createdAt: row.created_at,
  };
}

function toColumns(body: UpdateSiteBody) {
  const cols: Partial<Tables<"sites">> = {};
  if (body.name !== undefined) cols.name = body.name;
  if (body.addressText !== undefined) cols.address_text = body.addressText;
  if (body.landmark !== undefined) cols.landmark = body.landmark;
  if (body.latitude !== undefined) cols.latitude = body.latitude;
  if (body.longitude !== undefined) cols.longitude = body.longitude;
  if (body.zoneId !== undefined) cols.zone_id = body.zoneId;
  if (body.accessNotes !== undefined) cols.access_notes = body.accessNotes;
  return cols;
}

function fail(error: { message: string }): never {
  throw new Error(`database: ${error.message}`);
}

export function createSupabaseSitesStore(config: DbConfig): SitesStore {
  const db = (user: AuthUser) => createUserClient(config, user.accessToken);

  return {
    async list(user, businessId) {
      const client = db(user);
      const business = await client
        .from("businesses")
        .select("id")
        .eq("id", businessId)
        .maybeSingle();
      if (business.error) fail(business.error);
      if (!business.data) return null;
      const { data, error } = await client
        .from("sites")
        .select(SITE_COLUMNS)
        .eq("business_id", businessId)
        .is("archived_at", null)
        .order("name");
      if (error) fail(error);
      return data.map(toSite);
    },

    async create(user, businessId, body: CreateSiteBody) {
      const { data, error } = await db(user)
        .from("sites")
        .insert({ ...toColumns(body), name: body.name, business_id: businessId })
        .select(SITE_COLUMNS)
        .single();
      if (error) fail(error);
      return toSite(data);
    },

    async update(user, siteId, body) {
      const { data, error } = await db(user)
        .from("sites")
        .update(toColumns(body))
        .eq("id", siteId)
        .is("archived_at", null)
        .select(SITE_COLUMNS)
        .maybeSingle();
      if (error) fail(error);
      return data ? toSite(data) : null;
    },
  };
}
