import { CatalogueResponse, QuoteResponse } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { errorOf, ids, testApp } from "../test-support";

const quoteBody = {
  categoryCode: "cleaning_regular",
  siteId: ids.site,
  scheduledStart: "2026-12-08T09:00:00+00:00",
  items: [
    { rateItemId: ids.room, quantity: 3 },
    { rateItemId: ids.fridge, quantity: 1 },
  ],
};

describe("GET /catalogue", () => {
  it("lists enabled zones and default prices without a login", async () => {
    const res = await testApp().call("GET", "/catalogue", undefined, null);
    expect(res.status).toBe(200);
    const body = CatalogueResponse.parse(await res.json());
    expect(body.zones.map((z) => z.code)).toEqual(["osu"]);
    expect(body.categories[0]?.items.map((i) => [i.code, i.unitPrice.amount])).toEqual([
      ["standard_room", 6000],
      ["addon_fridge", 4000],
    ]);
  });

  it("shows a zone's own prices", async () => {
    const res = await testApp().call("GET", `/catalogue?zoneId=${ids.osu}`, undefined, null);
    const body = CatalogueResponse.parse(await res.json());
    expect(body.categories[0]?.items[0]).toMatchObject({
      id: ids.roomOsu,
      unitPrice: { amount: 6500 },
    });
  });

  it("refuses a disabled zone", async () => {
    const res = await testApp().call("GET", `/catalogue?zoneId=${ids.tema}`, undefined, null);
    expect(res.status).toBe(422);
  });
});

describe("POST /quotes", () => {
  it("prices from the rate card using the site's zone", async () => {
    const res = await testApp().call("POST", "/quotes", quoteBody);
    expect(res.status).toBe(200);
    const body = QuoteResponse.parse(await res.json());
    expect(body.lines.map((l) => l.total.amount)).toEqual([19500, 4000]);
    expect(body.total).toEqual({ amount: 23500, currency: "GHS" });
    expect(body.zoneId).toBe(ids.osu);
    expect(body.expiresAt).toBe("2026-12-07T09:00:00.000Z");
  });

  it("needs a login", async () => {
    expect((await testApp().call("POST", "/quotes", quoteBody, null)).status).toBe(401);
  });

  it("404s on a site the user can't see", async () => {
    const res = await testApp().call("POST", "/quotes", { ...quoteBody, siteId: ids.business });
    expect(res.status).toBe(404);
  });

  it("explains when a site has no zone yet", async () => {
    const res = await testApp().call("POST", "/quotes", { ...quoteBody, siteId: ids.siteNoZone });
    expect(res.status).toBe(422);
    expect((await errorOf(res)).code).toBe("site_not_in_zone");
  });

  it("returns pricing rule failures as 422 with a code", async () => {
    const res = await testApp().call("POST", "/quotes", {
      ...quoteBody,
      items: [{ rateItemId: ids.fridge, quantity: 1 }],
    });
    expect(res.status).toBe(422);
    expect((await errorOf(res)).code).toBe("no_base_item");
  });

  it("enforces the booking window", async () => {
    const res = await testApp().call("POST", "/quotes", {
      ...quoteBody,
      scheduledStart: "2026-12-07T08:30:00+00:00",
    });
    expect((await errorOf(res)).code).toBe("too_soon");
  });

  it("ignores any price the client sends", async () => {
    const res = await testApp().call("POST", "/quotes", {
      ...quoteBody,
      total: { amount: 1, currency: "GHS" },
    });
    expect(QuoteResponse.parse(await res.json()).total.amount).toBe(23500);
  });
});
