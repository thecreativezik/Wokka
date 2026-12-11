// Builds the ops console's demo marketplace in this worktree's local Supabase (once per database).
// Run with: pnpm --filter @wokka/api demo:marketplace
import { depsFromEnv } from "../src/deps";

const deps = depsFromEnv();
if (!deps.demo) {
  console.error("Demo mode is off (production or DEMO_MODE=0). Refusing to seed.");
  process.exit(1);
}
const started = Date.now();
const result = await deps.demo.seedMarketplace();
console.log(JSON.stringify(result), `in ${((Date.now() - started) / 1000).toFixed(1)}s`);
