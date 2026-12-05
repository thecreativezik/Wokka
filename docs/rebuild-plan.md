# Wokka rebuild plan

Source of truth for product direction: `docs/strategy.md` (WhatsApp Tasker Marketplace: Strategy and Build Plan, Dec 3 2026).
Addition from Isaac not in the strategy: build the **full web dashboard for businesses**, so a business can do all its hiring
(booking, recurring schedules, sites, team, invoices) on the web as well as on WhatsApp. Web and WhatsApp are two front doors
to the same booking engine.

Status: APPROVED by Isaac on 2026-12-05. Visual direction: keep the old Wokka purple and logo; everything else in the old UI goes.

## 1. Delete (the old two-sided "browse workers" MVP)

The old app has customers browsing worker profiles and taskers setting their own price. The new model is a managed marketplace
with a rate card, so none of the old flows survive.

| Path                                                                                                                                | Why it goes                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/` (all of it: auth pages, `worker/[id]`, `booking/[id]`, `tasker/*`, `worker/dashboard`, components, middleware)               | Browse-and-book flow, password auth, deprecated `@supabase/auth-helpers-nextjs` |
| `src/lib/supabase/schema.sql`, `rls.sql`                                                                                            | Old data model (worker profiles, tasker-set price). Replaced by migrations      |
| `Docs/Wokka MVP_*.md/.pdf`, `Docs/Wokka MVP Architecture*`                                                                          | Old PRD, plan and prompts contradict the new strategy                           |
| `public/*.svg`                                                                                                                      | create-next-app placeholders                                                    |
| `.cursor/rules/folder-rule.mdc`                                                                                                     | Points at an old path (`/Users/.../Code/Wokka/wokka`) that no longer exists     |
| Root `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `README.md` | Replaced by a monorepo root                                                     |

Kept: `.git`, `.gitignore` (updated), `.paradev/` (updated for the monorepo), `docs/strategy.md`, this plan.

## 2. New structure: monorepo, frontend and backend split

```
apps/
  web/            Next.js (App Router) on Vercel. All web UI.          FRONTEND
  api/            Backend service (Hono on Node, Vercel functions).    BACKEND
                  The only thing that talks to the database, AI model,
                  WhatsApp, Paystack and the KYC provider.
packages/
  contracts/      Shared API types + zod schemas (request/response).   BACKEND owns, FRONTEND consumes
  core/           Domain logic: job state machine, rate-card pricing,  BACKEND
                  commission, matching/dispatch, strikes, payouts calc
  db/             Supabase migrations, RLS policies, generated types,  BACKEND
                  seed data (zones, categories, starter rate card)
  agent/          Conversational agent: prompts, tool definitions,     BACKEND
                  voice-note transcription, human-handover rules
  channels/       Channel adapters. whatsapp/ now, telegram/ later.    BACKEND
  ui/             Design system: tokens, components, icons.            FRONTEND
docs/             strategy.md, rebuild-plan.md, architecture notes, ADRs
.paradev/         Workspace setup/run/teardown (two dev servers, two ports)
```

Why a separate `apps/api` rather than Next.js route handlers: the strategy says every WhatsApp message and every dashboard
action goes through one backend. A separate API gives the two chats a hard boundary (frontend never touches the DB or secrets),
and the same endpoints serve web, WhatsApp and later Telegram.

Tooling: pnpm workspaces + Turborepo, TypeScript strict, Biome or ESLint, Vitest. The frontend talks to the API through a typed
client generated from `packages/contracts`, and builds against mocks until each endpoint is live.

## 3. Backend scope (apps/api + packages)

Two rules from the strategy drive everything:

- **Channel-neutral core.** WhatsApp is an adapter; the booking engine never knows which channel a message came from.
- **Jobs are a state machine:** requested → quoted → paid → assigned → in_progress → completed → confirmed → paid_out, plus
  disputed and cancelled. Every transition is logged in `job_events`; every message hangs off a job.
- **Prices come from code, never the model.** The agent calls tools; code decides price, availability, matching, payment,
  refunds, strikes.

Data model (Supabase Postgres + RLS):

- Identity: `users`, `channel_identities` (WhatsApp/Telegram number ↔ user), `otp_codes`, roles (ops, business_member,
  agency_member, tasker, customer)
- Supply: `agencies`, `agency_members`, `taskers` (independent or agency), `tasker_kyc` (provider reference, not ID images),
  `guarantors`, `tasker_zones`, `tasker_skills`, `strikes`, access level (graduated access)
- Demand: `businesses`, `business_members` (team access), `sites`, `customers`
- Catalogue: `zones` (switch on one at a time), `service_categories` (all 5, `enabled` flag), `rate_cards`, `rate_items`
  (rooms/area/kg/add-ons/zone), `commission_rules` (one-off individual / agency / recurring)
- Work: `jobs`, `job_events`, `job_offers` (first accept wins), `schedules` (recurring), `quotes` (repairs), `checkins`,
  `job_photos`, `ratings` (both sides)
- Money: `payments` (collections), `payouts` (advance + balance), `ledger_entries`, `protection_fund`, `invoices`,
  `subscriptions` (later)
- Trust: `incidents` (no-show, quality, damage, theft) with status and resolution
- Messaging: `conversations`, `messages`, `message_templates`, `handover` state (agent vs human)

Services and endpoints:

1. WhatsApp Cloud API webhook (verify, receive text/voice/location/image/button replies), outbound sender, template registry
2. Agent: booking conversation for customers, sign-up and job-offer flow for taskers, voice-note transcription, tool calls into
   `core`, handover to a human on disputes/safety/anger/2 failed attempts
3. Rate-card pricing engine and quote endpoint (used by the agent and by the web booking form)
4. Paystack: mobile money collection prompt, payment webhook, transfers for advance and balance payouts, 24h auto-confirm
5. Dispatch: match by zone/skill/access level/availability, offer to taskers, standby pool, 60-min no-show rule
6. Job queue for timed work: evening-before confirmation, reminders, auto-confirm, auto-release, recurring job creation
7. KYC provider integration (Smile ID or Dojah) for Ghana Card + selfie; mobile money name lookup
8. Auth: one-time code sent to the user's WhatsApp, exchanged for a Supabase session. No passwords
9. REST API for every dashboard (ops, business, agency, customer, tasker), scoped by role with RLS as the second wall

## 4. Frontend scope (apps/web + packages/ui)

| Surface                       | Who                       | Screens                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth                          | Everyone                  | Phone number → WhatsApp code → role-based redirect                                                                                                                                                                                                                                                                                                                                |
| **Business dashboard (full)** | Business owners and staff | Overview (upcoming jobs, spend), **book a job** (site, service, size, date/time, add-ons → instant rate-card price → pay), **recurring schedules**, job detail with live status, tasker name/photo, check-in and before/after photos, confirm and rate, raise an issue, **sites**, **team** (invite by phone, roles), **invoices and receipts**, spend by site, plan/subscription |
| Operations console (you two)  | Founders                  | Live jobs board, chat takeover (read and reply in any WhatsApp thread), vetting queue, incidents/disputes, payouts, rate-card and zone/category editor, taskers and agencies                                                                                                                                                                                                      |
| Agency dashboard              | Agencies                  | Roster, assign staff to offered jobs, earnings by staff member, payouts                                                                                                                                                                                                                                                                                                           |
| Customer page                 | Individuals               | Booking history and receipts (minimal)                                                                                                                                                                                                                                                                                                                                            |
| Tasker page                   | Independents              | Earnings and documents (later; chat covers it)                                                                                                                                                                                                                                                                                                                                    |
| Marketing site                | Public                    | Landing for businesses and short-let hosts, "for taskers/agencies" page, wa.me links and QR                                                                                                                                                                                                                                                                                       |

Build order for the frontend: design system and app shell → auth → business dashboard → operations console → agency dashboard →
customer and tasker pages → marketing site. (The strategy puts the ops console first; the business dashboard leads here because
Isaac wants web hiring as a first-class channel. The ops console follows right after, since the pilot cannot run without it.)

## 5. Working agreement for the two chats

- **Frontend chat** owns `apps/web`, `packages/ui`. **Backend chat** owns `apps/api`, `packages/{contracts,core,db,agent,channels}`,
  `supabase/` and secrets.
- `packages/contracts` is the handshake. Backend writes the schema for an endpoint first; frontend builds against it with mocks.
  Frontend asks for changes rather than editing contracts.
- Both work in this one worktree, so each chat stages only its own paths (`git add apps/web packages/ui`, never `git add -A`) and
  commits small and often.
- Root files (`package.json`, `turbo.json`, `pnpm-workspace.yaml`, `.paradev/`, `.gitignore`) are created once by the backend chat
  during scaffolding; after that, changes are announced in the other chat.

## 6. Paradev workspace changes

- `setup.sh`: `pnpm install` instead of `npm ci`; copy `.env*` into `apps/web` and `apps/api`; reserve **two** ports (web, api).
- `run.sh`: start both servers via Turborepo, web pointed at the api's port.
- `port.mjs`: allocate a pair per workspace.

## 7. Decisions needed before or during the build

- Job queue: Inngest, Trigger.dev, or Supabase Queues + pg_cron
- Speech-to-text that handles Twi, Ga and Pidgin mixed with English (test 2-3 providers on real voice notes)
- KYC provider: Smile ID vs Dojah
- Seller-of-record vs escrow (legal; affects ledger design, not the first screens)
- Product name / WhatsApp display name (needed for Meta verification)
- Visual direction for the dashboards: three directions to be explored with the prototype skill

## 8. Decided

- Brand: keep the old Wokka purple, Tailwind indigo-600 `#4F46E5` (indigo-700 on hover, indigo-500 for focus rings). The logo
  is the text wordmark "Wokka" for now; Isaac may supply a logo file later. Nothing else carries over from the old UI.
- UI libraries:
  - **UI SDK** (`@ui-sdk/react` + `@ui-sdk/core`, ui-sdk.dev, Vercel, in beta): every interactive control, including forms,
    OTP input, select/combobox, date picker, menus, dialogs, drawers, tabs, command and toast.
  - **Tremor** (copy-in, Tailwind + Recharts): everything UI SDK lacks for dashboards: charts (area, bar, donut, spark), BarList,
    CategoryBar, Tracker, ProgressBar, Card, Badge, Callout and Table markup. Only Tremor's display and chart components are
    copied into `packages/ui`. Interactive controls always come from UI SDK, so the app has one interaction model.
  - Later, when the ops console needs sorting, filtering and pagination: TanStack Table, a headless table engine, rendered
    through Tremor's table markup.
