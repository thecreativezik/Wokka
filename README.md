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
pnpm --filter @wokka/api test:integration   # API end to end against this worktree's local Supabase
pnpm --filter @wokka/db check:migrations   # apply migrations + seed to a throwaway Postgres 17 and run RLS/state-machine checks (no Docker)
```

Dev servers read `WEB_PORT` and `API_PORT`. The web app reaches the API at `NEXT_PUBLIC_API_URL`.
Amounts are integer pesewas everywhere.

## Database

- Hosted: Supabase project **Wokka Marketplace** (`qvimrdbwqhozbnsyjcsv`, London). The CLI is linked to it.
- Local: each worktree gets its own Supabase via the CLI's experimental stack (no Docker needed on Apple
  silicon; uses Docker when it's running). The Paradev Run button starts it and passes `SUPABASE_URL`,
  `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` to the api.
- Migrations: `supabase/migrations`. Seed (placeholder prices): `supabase/seed.sql`.

```sh
pnpm supabase start                       # this worktree's local Supabase
pnpm supabase migration new <name>        # new migration file
pnpm supabase migration up --local        # apply new migrations locally
pnpm supabase db reset --local            # rebuild local db from migrations + seed
pnpm --filter @wokka/db gen:types         # regenerate packages/db/src/database.types.ts
pnpm supabase db push --remote            # apply migrations to the hosted project
```

Never run `supabase config push`: the local config has test phone numbers and codes that must not reach the hosted project.
