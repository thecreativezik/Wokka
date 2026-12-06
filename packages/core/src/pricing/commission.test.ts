import { describe, expect, it } from "vitest";
import { commissionKindFor, splitPrice } from "./commission";

describe("splitPrice", () => {
  it("matches the strategy's worked example: GHS 300 at 15%", () => {
    expect(splitPrice(30000, 1500)).toEqual({ commissionPesewas: 4500, payoutPesewas: 25500 });
  });

  it("rounds commission half-up and keeps the parts summing to the price", () => {
    for (const [price, bps] of [
      [18001, 1750],
      [999, 1250],
      [1, 900],
      [12345, 1750],
    ] as const) {
      const { commissionPesewas, payoutPesewas } = splitPrice(price, bps);
      expect(commissionPesewas + payoutPesewas).toBe(price);
      expect(commissionPesewas).toBe(Math.round((price * bps) / 10_000));
    }
  });

  it("waives commission for founding-cohort jobs", () => {
    expect(splitPrice(20000, 1250, { foundingWaiver: true })).toEqual({
      commissionPesewas: 0,
      payoutPesewas: 20000,
    });
  });

  it("rejects non-integer amounts and out-of-range rates", () => {
    expect(() => splitPrice(10.5, 1000)).toThrow();
    expect(() => splitPrice(100, 10_001)).toThrow();
  });
});

describe("commissionKindFor", () => {
  it("prefers recurring, then agency, then individual", () => {
    expect(commissionKindFor({ isRecurring: true, taskerAgencyId: "a" })).toBe("recurring");
    expect(commissionKindFor({ isRecurring: false, taskerAgencyId: "a" })).toBe("one_off_agency");
    expect(commissionKindFor({ isRecurring: false, taskerAgencyId: null })).toBe(
      "one_off_individual",
    );
  });
});
