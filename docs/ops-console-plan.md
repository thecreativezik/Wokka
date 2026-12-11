# Wokka operations console: plan

Status: BUILDING, Dec 11 2026. `apps/ops` is live in demo mode with every page: Jobs (with dispatch, refunds, cancel, price and notes through audited functions), Overview, Incidents, Taskers, Customers, Money, Reports, Settings, Controls, and Team and audit. Conversations and WhatsApp/agent wait on the agent's message store. Isaac decided that the backend chat owns the console end to end; open decisions are in §8.
The brief came from Isaac through the WhatsApp demo chat. This plan answers its 12 must-haves.

## 1. Shape

- **A separate internal app, `apps/ops`** (Next.js), on its own domain (for example `ops.<domain>`). It is light only, uses Indigo #4F46E5 with the "Wokka" wordmark, and respects reduced motion. It is separate from the customer dashboard in `apps/web` because it has a stricter login (2FA is required), it never ships in customers' browsers, and it gives each chat clean ownership.
- **The same API.** Every console call goes to `apps/api` under `/ops/*`. Contracts live in `packages/contracts/src/ops/`, and the frontend builds against mocks until each route goes live, the same rhythm as the business dashboard.
- **Ownership (Isaac's decision):** the backend chat owns the whole console end to end: `apps/ops` screens, API, contracts, migrations, permissions, audit log, demo data, and the root-file changes (workspace entry, Paradev port). The frontend chat stays on `apps/web` and doesn't touch `apps/ops`.
- **No shared UI package for now.** `apps/ops` copies what it needs from `apps/web`:
  - the tokens in `globals.css` (indigo #4F46E5, ink and line colours, `--ease-out`);
  - Manrope via `next/font`;
  - the "Wokka" text wordmark;
  - UI SDK (`@ui-sdk/react`) and Tremor.

  If the two copies drift, extracting a shared `packages/ui` is a separate task later.
- **Ports:** api 3013, web 3012 and ops 3014 for Run; 3023 and 3024 for the backend chat's manual runs.
- **Design process (Isaac's rules):**
  - Exploration first: three directions behind the prototype skill's picker, started by Isaac typing `/prototype`, on the overview or jobs screen.
  - The emil-design-eng and mobile-native skills are loaded before building, and again after each pick. The phone version is built properly.
  - A UI finish pass runs before handover: 1440px and 390px, no horizontal overflow, the Impeccable detector.
  - Previews open in Dia.
  - The look follows the business dashboard's lessons: refined and quiet, one heading per screen, titles semibold with the description tight underneath and more space before content, one selected style (small chips filled indigo, larger options outlined indigo), few corner sizes, and hairline borders.
- **Money only moves through code.** Every money or status change goes through a database function that writes its records, its `job_events` row and an `audit_log` row in one transaction. The console has no raw editing. Read-only views read through the API.

## 2. Staff, roles and 2FA

- `staff_members (user_id, role, status, invited_by, invited_at, last_seen_at)` replaces `profiles.is_ops`. `app.is_ops()` keeps working and means "is an active staff member", so existing RLS is unaffected.
- **Login:** the same phone code as everyone else, then an **authenticator-app code (TOTP)** through Supabase MFA. Supabase's TOTP MFA is free and puts `aal2` in the login token. Every `/ops/*` route rejects tokens that aren't `aal2`.
- **In demo mode** 2FA is simulated like the phone login: the second step accepts the fixed code 123456, no authenticator app is needed, and the console shows a "2FA simulated (demo)" badge.
- **Invites:** a super admin invites a staff member by phone and role. The invitee logs in, enrols 2FA and becomes active.

### Role matrix

| Capability | super_admin | ops | finance | support | read_only |
| --- | :-: | :-: | :-: | :-: | :-: |
| See everything (overview, jobs, people, money, reports) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Take over chats and reply | ✓ | ✓ | – | ✓ | – |
| Dispatch: assign, reassign, standby, cancel | ✓ | ✓ | – | – | – |
| Incidents: decide outcomes (redo, credit) | ✓ | ✓ | – | – | – |
| Refunds, payouts from held earnings or the fund, retry payouts | ✓ | – | ✓ | – | – |
| Price adjustment on a job (with a reason) | ✓ | ✓ | ✓ | – | – |
| Issue or void customer credits | ✓ | ✓ | ✓ | – | – |
| Taskers: approve, reject, suspend, strikes, access cap | ✓ | ✓ | – | – | – |
| Customers: block or flag | ✓ | ✓ | – | ✓ | – |
| Pricing and settings (new versions) | ✓ | – | ✓ | – | – |
| Kill switches | ✓ | ✓ (dispatch and agent only) | ✓ (payouts only) | – | – |
| Staff and roles, audit log | ✓ | – | – | – | – |
| CSV export | ✓ | ✓ | ✓ | – | – |

Personal data in exports (phones, names) is masked unless the role is super_admin or finance.

## 3. Pages (the 12 must-haves)

1. **Overview** (live): today's and this week's jobs by status, GMV, take, payouts owed and paid, open incidents, no-show risk (jobs starting within 2h with no "leaving now"), supply against demand by zone, and the handover queue count. It refreshes every 15 s.
2. **Jobs and dispatch:** search and filter every job, and see the full timeline (events, photos, chat, payments, payouts, audit). Actions: assign or reassign, send to standby, cancel, refund (full or part), adjust price (reason required), mark confirmed or disputed.
3. **Conversations and takeover:** every WhatsApp thread (customer and tasker) with its 24-hour window state. Take over, reply as a person, hand back. The handover queue shows the reason: anger, 2 failed attempts, dispute or safety.
4. **Taskers and vetting:** the applicant pipeline (KYC, mobile money name match, guarantor call, the agreed police-check workflow, trial job). Actions: approve, reject, suspend, issue or void strikes. Shows effective access level with the ops cap, zones, skills, ratings and earnings.
5. **Customers and businesses:** profiles, sites, bookings, credits (issue or void), ratings given and received, block or flag. For businesses: members, schedules and invoices.
6. **Incidents and disputes:** no-show, quality, damage and theft cases, with evidence photos and statements, and a 48-hour decision clock for damage. Outcomes: redo, credit, refund, or payout from held earnings or the protection fund.
7. **Money:**
   - payments and payouts (advance and balance), with failed payouts and a retry action;
   - the ledger;
   - the protection fund and `vetting_costs`;
   - daily reconciliation against Paystack;
   - the working-capital float (payouts due against settlements expected).
8. **Pricing and settings:** versioned rate cards and items, zones (enable or disable, transport advance), commission rules, and every placeholder setting (clean jobs before unattended work, police-check validity, strike expiry, quote hold, booking window, auto-confirm hours, no-show cut-off, credit amounts).
9. **WhatsApp and agent health:**
   - templates and their approval status;
   - message volume and Meta cost;
   - delivery failures;
   - agent stats (resolution rate, handover rate, turns to book);
   - transcript review (read every chat for the first 100 jobs).
10. **Controls:** pause dispatch (globally or by zone), pause payouts, pause new sign-ups, turn the agent off (people handle every chat). Shows DEMO_MODE status.
11. **People and permissions:** staff, roles, invites, 2FA status, and the full audit log (who, what, before, after, when).
12. **Reports:** cohort and repeat rate, tasker reliability (no-shows, acceptance rate, decline reasons that feed the rate-card review), zone economics, and CSV export.

## 4. Data to add (migrations)

| Area | New |
| --- | --- |
| Staff and audit | `staff_members`, `staff_invites`, `audit_log` (append-only: actor, role, action, entity, before/after jsonb, reason, request id, at) |
| Settings and controls | `settings` (key, jsonb value, version) and `settings_versions`, holding the placeholder numbers that live in code today. Kill switches are settings rows checked by dispatch, payouts, sign-up and the agent. |
| Conversations | `conversations`, `messages` (direction, kind, template, delivery status, cost), `handovers` (reason, taken_by, returned_at), `message_templates` (category, status) |
| Supply | `job_offers` (offered, accepted, declined plus reason, expired), `strikes`, `kyc_checks`, `guarantors`, `background_checks`, `consents` (as agreed with the WhatsApp chat), `app.tasker_access()` for the effective level |
| Demand | `customer_credits` (issued, applied, voided, all posted to the ledger), `account_flags` (blocked, watch), `sites.kind` (home or business) and `jobs.someone_present` |
| Incidents | `incident_evidence` (photo, statement, from whom), `incidents.decision_due_at`, and outcome actions that call refund, credit, redo-job and payout functions |
| Money | `refunds`, payout retry fields, `reconciliation_runs` and `reconciliation_items`, protection-fund postings (a share of each commission, as a setting), a `vetting_costs` expense account, a manual-expense function |
| Reports | SQL views: daily metrics, cohort repeat, tasker reliability, zone economics |

**Tasker vetting decisions (Isaac, Dec 11):**
- The police-check fee is free for the first group of workers (Wokka absorbs it). Later workers repay it from their first payouts, through a recovery posting.
- Unattended work needs a clear check plus 5 clean jobs; the 5 is a setting.
- Check records (outcome and reference only) are deleted 24 months after offboarding.
- Routes: self_supplied (Wokka pays) and agency_attested. CID employment vetting waits for the lawyer.
- Worker onboarding in WhatsApp comes after the agent work. The console comes first, and shows these states from the demo data.

Demo seed scripts: `docs/demo-scenarios.md`.

Privacy rules carry over: no offence details are stored, certificate scans are deleted after verification, and personal data is masked in exports by role.

## 5. API (contracts in `packages/contracts/src/ops/`)

Every route is under `/ops`, needs a staff token at `aal2` (or the demo 2FA step), is checked against the role matrix, and audits every mutation.

**Every list endpoint has the same shape from the start:** cursor pagination, a `total` count, and its filter and sort options as enums in the contract, so the frontend builds filters and tables once. In the contracts this is one `opsList(item, filters)` helper.

### Conventions (agreed with the frontend chat)

- **Detail endpoints return `can`:** a map of action to `{ allowed, reason? }` for this staff member's role and the record's current status, for example `refund: { allowed: false, reason: "Not paid yet" }`. The screens never re-implement role or status rules; they show the button disabled with the reason.
- **Mutations:**
  - Every mutation returns the updated entity plus `auditId`, so the screen doesn't refetch.
  - Every money action takes an `Idempotency-Key` header.
  - Reasons are an enum per action plus optional free text, defined in the contract.
  - A `403` names the missing capability.
- **Dry runs:** refund, adjust-price, payout-from-fund and incident decide accept `?dryRun=1`. A dry run returns the money split (customer gets X, tasker clawback Y, fund Z, ledger lines) without committing, so confirm dialogs show real numbers.
- **Audit diffs:** audit entries return their changes as `[{ field, label, before, after }]` with human labels, for both the audit log and the job timeline.
- **Data rules:**
  - Money is always the shared `Money` type (pesewas).
  - Times are ISO with offset, shown in Africa/Accra.
  - Phones are masked unless the role may see them.
  - Photos come as signed URLs with an expiry, plus a thumbnail URL.
  - Anything from a demo provider has `simulated: true`.
- **Job codes:** jobs keep their human `ref` (`WK-000123`), and you can search by it.

- **Shell:**
  - `GET /ops/me`: staff identity, role, capabilities, 2FA state and the demo flag.
  - `GET /ops/counts`: navigation badges for handovers waiting, open incidents, damage cases near the 48h deadline, failed payouts, pending applicants and transcripts to review. Cheap enough to poll every 15 s.
  - `GET /ops/search?q=`: job codes, people by phone or name, and businesses, grouped by type, for a ⌘K palette.
- **Overview:**
  - `GET /ops/overview?range=today|week`: every metric as `{ value, previous }` against the previous period of the same length, plus a series (hourly for today, daily for the week) for jobs, GMV and take.
  - `GET /ops/zones/supply-demand`: per zone, active taskers, open jobs and unfilled jobs in 2-hour buckets.
  - `GET /ops/alerts`: no-show risk, the 48h damage clock, failed payouts and handovers.
- **Jobs:**
  - `GET /ops/jobs` (searchable by code).
  - `GET /ops/jobs/:id` returns a **header**:
    - code and status;
    - customer or business (name, masked phone, flags);
    - site (address, landmark, location, access notes, kind);
    - tasker (name, masked phone, rating, effective access level);
    - schedule (start, window, leaving-now, check-in, check-out);
    - items and quote lines with price adjustments and their reasons;
    - payment and payout summary;
    - linked incident and conversation ids;
    - risk flags such as `no_show_risk`.
  - It also returns **one `timeline[]`** sorted by time, plus `can`. Each timeline item has a kind (event, message, photo, payment, payout, offer, audit, note), with `id`, `at`, `actor { type: customer|tasker|staff|system|agent, name }`, a payload per kind, and `simulated`.
  - `GET /ops/jobs/:id/candidates`: taskers ranked for the job, each with zone and distance, skills fit, reliability, rating, load and conflicts at that time, effective access level, and the reasons for the rank.
  - `POST /ops/jobs/:id/{assign,reassign,standby,cancel,refund,adjust-price,confirm,dispute,note}`.
- **Conversations:**
  - `GET /ops/conversations`.
  - `GET /ops/conversations/:id`, with messages paged backwards (`before=` cursor). It includes the 24-hour window's `expiresAt`, whether replying needs a template and which templates are allowed, and `heldBy` and `heldSince`.
  - `POST /ops/conversations/:id/{takeover,reply,handback}`. Takeover returns `409` when another staff member holds the conversation.
  - `GET /ops/handovers`.
- `GET /ops/taskers`, `GET /ops/taskers/:id` (availability, upcoming jobs, document status only and never scans, strike history with expiry dates, an earnings series, masked payout method, offer acceptance rate with decline reasons), `POST /ops/taskers/:id/{approve,reject,suspend,reinstate,access-cap}`, `POST /ops/taskers/:id/strikes`, `POST /ops/strikes/:id/void`, `POST /ops/background-checks/:id/{submit,result}`
- `GET /ops/customers`, `GET /ops/customers/:id`, `GET /ops/businesses/:id`, `POST /ops/customers/:id/{credits,flag,block}`, `POST /ops/credits/:id/void`
- `GET /ops/incidents`, `GET /ops/incidents/:id`, `POST /ops/incidents/:id/{evidence,decide}`
- `GET /ops/payments`, `GET /ops/payouts`, `POST /ops/payouts/:id/retry`, `GET /ops/ledger`, `GET /ops/fund`, `GET /ops/float`, `GET /ops/reconciliation`, `POST /ops/reconciliation/run`, `POST /ops/expenses`
- `GET /ops/settings`, `POST /ops/settings/:key` (new version), `GET /ops/rate-cards`, `POST /ops/rate-cards` (draft), `POST /ops/rate-cards/:id/activate`, `PATCH /ops/zones/:id`, `POST /ops/commission-rules`
- `GET /ops/agent/health`, `GET /ops/templates`, `GET /ops/transcripts?review=pending`, `POST /ops/transcripts/:id/reviewed`
- `GET /ops/controls`, `POST /ops/controls/:switch` (with a reason)
- `GET /ops/staff`, `POST /ops/staff/invites`, `PATCH /ops/staff/:id`, `GET /ops/audit`
- `GET /ops/reports/{cohorts,reliability,zones}`, `GET /ops/reports/:name.csv`

## 6. Demo mode

- **The console runs fully on demo data.** `POST /ops/demo/seed` builds a whole marketplace:
  - about 30 taskers, with applicants at every pipeline stage;
  - 4 weeks of jobs across the 5 zones;
  - repeat and one-off customers;
  - incidents of each kind (one damage case with the 48h clock running);
  - failed and retried payouts;
  - WhatsApp conversations with transcripts, built from the WhatsApp prototype's scenarios;
  - a few handovers waiting.
- **Simulated parts are labelled.** Anything from a demo provider (payments, KYC, police checks, Meta delivery and cost, Paystack reconciliation) carries `simulated: true` in the API, and the console shows a "Simulated" badge. Pages for providers that aren't connected say so, for example "KYC: simulated, no provider connected".
- **Demo staff:** in demo mode, the first person to log in to the console becomes `super_admin`, so Isaac can try it straight away. That never happens in production, where the first super admin is created from the command line.

## 7. Build order (each phase ships and is usable)

The daily-use core comes first so it shapes the design language. The overview comes last because its numbers depend on every other area. The backend chat builds every phase, API and screens together.

1. **Foundation plus the full demo dataset:** staff roles, 2FA (simulated in demo), audit log, settings and kill switches (**Controls**), and the rich demo marketplace (realistic data from day one: long names, empty queues, many incidents). Then the design exploration (Isaac types `/prototype`), then the chosen direction becomes the console shell, navigation and a placeholder **Overview**.
2. **Jobs and dispatch, plus incidents:** the timeline, the dispatch actions, refunds and credits through audited functions, incident decisions, and the 48h clock.
3. **Taskers and vetting:** the pipeline, strikes, effective access level, and the police-check workflow (simulated KYC and checks). Dispatch needs a real tasker pool.
4. **Money:** payments, payouts with retry, the ledger, the protection fund, the float, and reconciliation (simulated against demo payments).
5. **Customers and businesses:** this includes the Team, Schedules and Invoices backends already promised to the business dashboard.
6. **Conversations and agent health:** this needs the conversation data model. Until the WhatsApp agent exists, threads are demo transcripts and takeover works on them.
7. **The Overview, built for real** from the other areas' data.
8. **Reports and CSV export.**

Each phase starts with its contracts, then the API, then the screens, and is verified end to end in demo mode before the next phase.

## 8. Decisions for Isaac

1. ~~Separate app or an area inside the dashboard?~~ Decided: a separate `apps/ops`, owned end to end by the backend chat.
2. 2FA with an authenticator app (Google Authenticator, Authy and so on) for all staff: OK?
3. The first staff: Isaac and the co-founder as `super_admin`. Any other roles needed now?
4. The protection-fund share of each commission (a placeholder setting until you decide).
5. ~~Build order?~~ Decided: the console comes first (Isaac, Dec 11). The Team, Schedules and Invoices backends arrive in phase 5.
6. ~~Commits?~~ The standing rule applies: commit in small steps and push after every commit, staging only console and backend paths.
