import { z } from "zod";
import { Zone } from "./catalogue";
import { Id, IsoDateTime } from "./common";

export const Site = z.object({
  id: Id,
  businessId: Id.nullable(),
  name: z.string(),
  addressText: z.string().nullable(),
  landmark: z.string().nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  /** Null until ops place the site in a zone; a site outside enabled zones can't be booked. */
  zone: Zone.nullable(),
  accessNotes: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type Site = z.infer<typeof Site>;

/** GET /businesses/:businessId/sites */
export const ListSitesResponse = z.object({ items: z.array(Site) });
export type ListSitesResponse = z.infer<typeof ListSitesResponse>;

/** POST /businesses/:businessId/sites */
export const CreateSiteBody = z.object({
  name: z.string().trim().min(1).max(120),
  addressText: z.string().trim().max(500).optional(),
  landmark: z.string().trim().max(200).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  zoneId: Id.optional(),
  accessNotes: z.string().trim().max(1000).optional(),
});
export type CreateSiteBody = z.infer<typeof CreateSiteBody>;

/** PATCH /sites/:siteId */
export const UpdateSiteBody = CreateSiteBody.partial();
export type UpdateSiteBody = z.infer<typeof UpdateSiteBody>;
