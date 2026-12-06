import { JobStatus } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { assertTransition, canTransition, isTerminal, JOB_TRANSITIONS } from "./state-machine";

describe("job state machine", () => {
  it("covers every status", () => {
    expect(Object.keys(JOB_TRANSITIONS).sort()).toEqual([...JobStatus.options].sort());
  });

  it("walks the happy path", () => {
    const path = [
      "requested",
      "quoted",
      "paid",
      "assigned",
      "in_progress",
      "completed",
      "confirmed",
      "paid_out",
    ] as const;
    const steps = path.slice(1).map((to, i) => canTransition(path[i] ?? to, to));
    expect(steps.every(Boolean)).toBe(true);
  });

  it("blocks skipping steps and leaving terminal states", () => {
    expect(canTransition("paid", "paid_out")).toBe(false);
    expect(canTransition("cancelled", "quoted")).toBe(false);
    expect(isTerminal("paid_out")).toBe(true);
    expect(() => assertTransition("confirmed", "disputed")).toThrow(/can't become disputed/);
  });
});
