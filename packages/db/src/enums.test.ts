import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as contracts from "@wokka/contracts";
import { describe, expect, it } from "vitest";

const migrationsDir = join(import.meta.dirname, "../../../supabase/migrations");
const sql = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join(migrationsDir, f), "utf8"))
  .join("\n");

/** Postgres enum name -> contracts zod enum. */
const pairs = {
  job_status: contracts.JobStatus,
  channel_kind: contracts.ChannelKind,
  actor_kind: contracts.ActorKind,
  business_role: contracts.BusinessRole,
  agency_role: contracts.AgencyRole,
  tasker_status: contracts.TaskerStatus,
  pricing_model: contracts.PricingModel,
  pricing_unit: contracts.PricingUnit,
  commission_kind: contracts.CommissionKind,
  payment_status: contracts.PaymentStatus,
  payout_kind: contracts.PayoutKind,
  payout_status: contracts.PayoutStatus,
  ledger_account_kind: contracts.LedgerAccountKind,
  incident_kind: contracts.IncidentKind,
  incident_status: contracts.IncidentStatus,
  photo_kind: contracts.PhotoKind,
  rating_direction: contracts.RatingDirection,
  staff_role: contracts.StaffRole,
  staff_status: contracts.StaffStatus,
};

function pgEnums(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const m of sql.matchAll(/create type public\.(\w+) as enum \(([^)]*)\)/g)) {
    const [, name = "", body = ""] = m;
    out.set(
      name,
      [...body.matchAll(/'([^']+)'/g)].map((v) => v[1] ?? ""),
    );
  }
  return out;
}

describe("database enums match @wokka/contracts", () => {
  const db = pgEnums();

  it("covers every database enum", () => {
    expect([...db.keys()].sort()).toEqual(Object.keys(pairs).sort());
  });

  for (const [name, schema] of Object.entries(pairs)) {
    it(name, () => {
      expect(db.get(name)).toEqual(schema.options);
    });
  }
});
