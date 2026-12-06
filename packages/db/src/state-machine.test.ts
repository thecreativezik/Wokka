import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { JOB_TRANSITIONS } from "@wokka/core";
import { describe, expect, it } from "vitest";

const dir = join(import.meta.dirname, "../../../supabase/migrations");

/** Latest definition of app.job_transition_allowed across all migrations. */
function sqlTransitions(): string[] {
  let latest = "";
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = readFileSync(join(dir, file), "utf8");
    const m = sql.match(/function app\.job_transition_allowed[\s\S]*?array\[([\s\S]*?)\]/);
    if (m?.[1]) latest = m[1];
  }
  return [...latest.matchAll(/'(\w+>\w+)'/g)].map((m) => m[1] ?? "").sort();
}

describe("job transitions", () => {
  it("are identical in the database and in @wokka/core", () => {
    const core = Object.entries(JOB_TRANSITIONS)
      .flatMap(([from, tos]) => tos.map((to) => `${from}>${to}`))
      .sort();
    expect(sqlTransitions()).toEqual(core);
  });
});
