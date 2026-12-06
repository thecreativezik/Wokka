import { describe, expect, it } from "vitest";
import { DomainError } from "../errors";
import { itemsForZone, priceJob } from "./engine";
import { card } from "./fixtures";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return "no error";
};

describe("priceJob", () => {
  it("prices lines and totals them in pesewas, ordered like the rate card", () => {
    const job = priceJob(card, {
      categoryCode: "cleaning_regular",
      zoneId: "osu",
      items: [
        { rateItemId: "fridge", quantity: 1 },
        { rateItemId: "room", quantity: 3 },
        { rateItemId: "bath", quantity: 2 },
      ],
    });
    expect(job.lines.map((l) => [l.rateItemId, l.totalPesewas])).toEqual([
      ["room", 18000],
      ["bath", 8000],
      ["fridge", 4000],
    ]);
    expect(job.totalPesewas).toBe(30000);
    expect(job.rateCardId).toBe("card-1");
  });

  it("charges the zone's override price even when the default item id is sent", () => {
    const job = priceJob(card, {
      categoryCode: "cleaning_regular",
      zoneId: "airport",
      items: [{ rateItemId: "room", quantity: 2 }],
    });
    expect(job.lines[0]).toMatchObject({
      rateItemId: "room-airport",
      unitPricePesewas: 7000,
      totalPesewas: 14000,
    });
  });

  it("resolves any row of an item code to the job zone's price", () => {
    const job = priceJob(card, {
      categoryCode: "cleaning_regular",
      zoneId: "osu",
      items: [{ rateItemId: "room-airport", quantity: 1 }],
    });
    expect(job.lines[0]).toMatchObject({ rateItemId: "room", unitPricePesewas: 6000 });
  });

  it("handles fractional quantities without float drift", () => {
    const job = priceJob(card, {
      categoryCode: "laundry",
      zoneId: "osu",
      items: [{ rateItemId: "kg", quantity: 3.5 }],
    });
    expect(job.totalPesewas).toBe(5250);
  });

  it.each([
    [
      "category_unavailable",
      {
        categoryCode: "cleaning_deep",
        zoneId: "osu",
        items: [{ rateItemId: "room", quantity: 1 }],
      },
    ],
    [
      "category_unavailable",
      { categoryCode: "nope", zoneId: "osu", items: [{ rateItemId: "room", quantity: 1 }] },
    ],
    [
      "needs_quote",
      { categoryCode: "repairs", zoneId: "osu", items: [{ rateItemId: "room", quantity: 1 }] },
    ],
    [
      "zone_unavailable",
      {
        categoryCode: "cleaning_regular",
        zoneId: "tema",
        items: [{ rateItemId: "room", quantity: 1 }],
      },
    ],
    ["no_items", { categoryCode: "cleaning_regular", zoneId: "osu", items: [] }],
    [
      "unknown_item",
      {
        categoryCode: "cleaning_regular",
        zoneId: "osu",
        items: [{ rateItemId: "ghost", quantity: 1 }],
      },
    ],
    [
      "wrong_category",
      {
        categoryCode: "cleaning_regular",
        zoneId: "osu",
        items: [{ rateItemId: "kg", quantity: 3 }],
      },
    ],
    [
      "duplicate_item",
      {
        categoryCode: "cleaning_regular",
        zoneId: "airport",
        items: [
          { rateItemId: "room", quantity: 1 },
          { rateItemId: "room-airport", quantity: 1 },
        ],
      },
    ],
    [
      "quantity_out_of_range",
      {
        categoryCode: "cleaning_regular",
        zoneId: "osu",
        items: [{ rateItemId: "room", quantity: 13 }],
      },
    ],
    [
      "quantity_out_of_range",
      { categoryCode: "laundry", zoneId: "osu", items: [{ rateItemId: "kg", quantity: 2.5 }] },
    ],
    [
      "quantity_step",
      { categoryCode: "laundry", zoneId: "osu", items: [{ rateItemId: "kg", quantity: 3.25 }] },
    ],
    [
      "quantity_step",
      {
        categoryCode: "cleaning_regular",
        zoneId: "osu",
        items: [{ rateItemId: "room", quantity: 1.5 }],
      },
    ],
    [
      "no_base_item",
      {
        categoryCode: "cleaning_regular",
        zoneId: "osu",
        items: [{ rateItemId: "fridge", quantity: 1 }],
      },
    ],
  ])("rejects with %s", (expected, request) => {
    expect(code(() => priceJob(card, request))).toBe(expected);
  });
});

describe("itemsForZone", () => {
  it("replaces defaults with zone overrides and keeps the rest", () => {
    expect(itemsForZone(card, "clean", "airport").map((i) => i.id)).toEqual([
      "room-airport",
      "bath",
      "fridge",
    ]);
    expect(itemsForZone(card, "clean", "osu").map((i) => i.id)).toEqual(["room", "bath", "fridge"]);
    expect(itemsForZone(card, "clean", null).map((i) => i.id)).toEqual(["room", "bath", "fridge"]);
  });
});
