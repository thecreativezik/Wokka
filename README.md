# Wokka

WhatsApp-first managed marketplace for cleaning and laundry in Accra, plus a web dashboard for businesses.
Product direction: [docs/strategy.md](docs/strategy.md). Structure and ownership: [docs/rebuild-plan.md](docs/rebuild-plan.md).

## Layout

| Path | What | Owner |
| --- | --- | --- |
| `apps/web` | Next.js web app (all dashboards, marketing site) | frontend |
| `apps/api` | Hono backend; the only thing that touches the DB, AI model, WhatsApp, Paystack, KYC | backend |
| `packages/contracts` | zod request/response schemas shared by api and web | backend |
| `packages/core` | Domain logic: job state machine, pricing, commission, dispatch | backend |
| `packages/db` | Typed Supabase client and generated types (migrations in `supabase/`) | backend |
| `packages/agent` | Conversational agent and tools | backend |
| `packages/channels` | WhatsApp (later Telegram) adapters | backend |
| `packages/ui` | Design system | frontend |

## Commands

```sh
pnpm install
pnpm dev         # all dev servers; in Paradev use the Run button (ports from .paradev/port.mjs)
pnpm typecheck
pnpm test
pnpm check       # Biome lint + format check (pnpm fix to apply)
pnpm --filter @wokka/db check:migrations   # apply migrations + seed to a throwaway Postgres 17 and run RLS/state-machine checks (no Docker)
```

Dev servers read `WEB_PORT` and `API_PORT`. The web app reaches the API at `NEXT_PUBLIC_API_URL`.
Amounts are integer pesewas everywhere.

Database: migrations in `supabase/migrations`, local seed in `supabase/seed.sql` (placeholder prices),
Supabase CLI config in `supabase/config.jsonc` (`pnpm supabase ...`). `supabase start` needs Docker.
