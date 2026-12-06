# Go-live checklist

Everything that has to be real before Wokka takes paying customers. While these are open, the app runs on test data: test login codes, fake or test payments, and demo controls that move jobs along by hand.

Last updated 6 December 2026. The backend and frontend chats add to this as they find more.

## 1. Accounts you need to open

| Item | Why it's needed | What to hand over |
| --- | --- | --- |
| **Paystack, Ghana business account** | The current Paystack account is Nigerian and can't charge Ghana mobile money ("Invalid provider"). Collections and tasker payouts both run through it. | Live secret key and webhook secret, stored as `PAYSTACK_SECRET_KEY` and `PAYSTACK_WEBHOOK_SECRET` on the API. |
| **Meta Business verification + WhatsApp Business Platform** | Login codes, booking chat, job offers to taskers and reminders all go over WhatsApp. Verification takes Meta days to weeks, so start first. | A dedicated phone number, the verified display name, and an access token for the Cloud API. |
| **WhatsApp message templates** | Anything sent outside the 24-hour window needs an approved template: login code, job offer, reminder, payout notice. | Submit them for approval once the number is verified. |
| **Login code delivery** | Login codes are currently test-only. Real codes need a provider: WhatsApp via the Cloud API (preferred), or SMS as a fallback. | Connect it to Supabase Auth on the hosted project. |
| **KYC provider (Smile ID or Dojah)** | Ghana Card + selfie checks for independent taskers. | API keys, and a decision on which provider. |
| **Domain and email** | A public address for the dashboard and for receipts. | Domain name. DNS goes to Vercel. |

## 2. Legal and compliance (from the strategy doc)

- [ ] **Seller of record or escrow:** take both options to a fintech lawyer before launch. This decides how money is held and is expensive to reverse.
- [ ] **Employment agency licence:** confirm with a lawyer that selling completed jobs isn't "procuring employment" under the Labour Act.
- [ ] **Data Protection Commission registration:** required before storing ID results, addresses and photos of premises.
- [ ] **Terms, privacy policy and protection policy:** publish the damage/theft cover limit so customers see it before booking.
- [ ] **Agency agreement:** liability for staff, response times, and a 12-month non-solicit of platform customers.

## 3. Switch off test mode

These exist only so the design can be tested without accounts. Each one must be off or gone in production.

- [ ] **Demo mode on the API** (any number logs in with `123456`, fake payments, demo job controls). It must be impossible to enable in production; confirm the flag is unset on the hosted API.
- [ ] **"Mark as paid (test mode)" button** in the web pay step. It already hides itself in production builds; remove it once real test payments work.
- [ ] **Web-side mocks** for routes the API hasn't shipped (`confirmJob`, `reportIssue`). They retire automatically when the backend marks each route live; check none remain in `apps/web/src/lib/api.server.ts`.
- [ ] **Placeholder prices:** replace the starter rate card with the one from the agency price survey.
- [ ] **Test numbers** (`+233200000001` to `+233200000003`) removed from the hosted auth config.

## 4. Hosting

- [ ] Deploy `apps/api` and `apps/web` (Vercel) against the hosted Supabase project "Wokka Marketplace" (London).
- [ ] Set production environment variables: Supabase keys, Paystack keys, WhatsApp token, `WEB_ORIGIN`, `API_URL`.
- [ ] Run the database migrations on the hosted project and check row-level security is on.
- [ ] Error monitoring and uptime alerts on both apps.
- [ ] Backups confirmed on the hosted database.

## 5. Operations ready before the first paying customer

- [ ] First zone cluster chosen and switched on (for example East Legon, Airport, Cantonments, Osu, Labone).
- [ ] 3–5 agencies and 20–30 vetted independent taskers signed in that cluster.
- [ ] Standby pool and the 60-minute no-show rule staffed.
- [ ] Who is on call for chat takeover, and during which hours.
- [ ] Transport advance amounts by zone, commission rates, and the founding-cohort offer decided.
- [ ] Protection fund share and per-incident cap decided.

## 6. Before calling the web dashboard done

- [ ] Test on a real phone (iPhone and Android): tap feedback, no zoom into inputs, notch and home-bar spacing, sheets swipe to close. Desktop emulation can't show these.
- [ ] The remaining business screens: Bookings, Schedules, Sites, Team, Invoices.
- [ ] Operations console for the two of you (live jobs, chat takeover, vetting queue, disputes, payouts, rate-card editor).
