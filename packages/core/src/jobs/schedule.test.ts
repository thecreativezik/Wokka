import { describe, expect, it } from "vitest";
import { assertBookable } from "./schedule";

const now = new Date("2026-12-07T08:00:00Z");

describe("assertBookable", () => {
  it("accepts a slot with enough notice inside working hours", () => {
    expect(() => assertBookable(new Date("2026-12-07T10:00:00Z"), now)).not.toThrow();
    expect(() => assertBookable(new Date("2026-12-08T18:00:00Z"), now)).not.toThrow();
  });

  it.each([
    ["too_soon", "2026-12-07T09:30:00Z"],
    ["too_far_ahead", "2027-03-01T09:00:00Z"],
    ["outside_hours", "2026-12-08T06:30:00Z"],
    ["outside_hours", "2026-12-08T18:30:00Z"],
  ])("rejects %s", (code, start) => {
    expect(() => assertBookable(new Date(start), now)).toThrow(expect.objectContaining({ code }));
  });
});
