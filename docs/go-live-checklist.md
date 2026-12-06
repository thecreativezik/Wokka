# Go-live checklist

Everything that has to be real before Wokka takes paying customers. Until then the app runs in **demo mode**: any Ghana number logs in with code `123456`, payments are simulated, and demo controls move visits along by hand. Nothing in demo mode touches real money or sends real messages.

Last updated 6 December 2026, from both the backend and frontend chats.

## 1. Register the business first

Most of what follows needs a registered company: a Paystack Ghana account with live keys and Transfers (for tasker payouts), and Meta business verification.

## 2. Accounts to open

| Item | Why it's needed | What to set up |
| --- | --- | --- |
| **Paystack, Ghana business account** | The current account is Nigerian and can't charge Ghana mobile money ("Invalid provider"). Collections and payouts both run through it. | Live secret key as `PAYSTACK_SECRET_KEY` on the API. Webhook URL `https://<api>/webhooks/paystack`, with its signing secret as `PAYSTACK_WEBHOOK_SECRET`. Confirm Paystack accepts the placeholder customer email (`<phone>@customers.wokka.invalid`), or set `PAYMENT_EMAIL_DOMAIN`. |
| **Meta business verification + WhatsApp Business Platform** | Login codes, the booking chat, job offers to taskers and reminders all go over WhatsApp. Verification runs on Meta's timeline, so start first. | A dedicated number, an approved display name, an authentication (copy-code) template, a system-user token and the app secret, all in the API environment. |
| **WhatsApp message templates** | Anything sent outside the 24-hour window needs an approved template: login code, job offer, reminder, payout notice. | Submit them once the number is verified. |
| **KYC provider (Smile ID or Dojah)** | Ghana Card + selfie checks for independent taskers. | Choose one and add its API keys. |
| **Domain** | The public address for the dashboard and receipts. | Point DNS at Vercel. |

## 3. Legal and compliance

- [ ] **Seller of record or escrow:** settle with a fintech lawyer before taking real money. It decides how money is held and is expensive to reverse.
- [ ] **Employment agency licence:** confirm that selling completed jobs isn't "procuring employment" under the Labour Act.
- [ ] **Data Protection Commission registration:** required before storing ID results, addresses and photos of premises.
- [ ] **Terms, privacy policy and protection policy:** publish the protection-fund cap per incident, so customers see it before booking.
- [ ] **Agency agreement:** agencies stay liable for their staff, commit to response times, and agree not to take platform customers direct for 12 months.

## 4. Hosting

- [ ] **Supabase, hosted project "Wokka Marketplace" (London):** enable the phone provider, with the Send SMS hook pointing at the API. Set the Site URL and redirect URLs to the real web domain. Never run `supabase config push`, because the local config contains test numbers.
- [ ] **Deploy the API** (Vercel, London region) with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `WEB_ORIGIN` set to the web domain, and the Paystack variables. Leave `DEMO_MODE` unset; the API refuses to start with demo mode on in production.
- [ ] **Deploy the web app** (Vercel) with `API_URL` pointing at the API.
- [ ] Run migrations on the hosted database and confirm row-level security is on.
- [ ] Error monitoring, uptime alerts and backups.

## 5. Business numbers

Replace the placeholders with real figures:
- [ ] **Rate card:** from the agency price survey.
- [ ] **Commission rates:** now 17.5% for individual taskers, 12.5% for agency taskers, 9% for recurring.
- [ ] **Transport advances by zone.**
- [ ] **Booking window:** now 2 hours' notice, up to 60 days ahead, starting 07:00–18:00.
- [ ] **Zones:** switch each on only once it has enough taskers.

## 6. Still to build before a real pilot

- [ ] **Backend:**
  - deliver login codes over WhatsApp, and the inbound WhatsApp webhook and booking agent;
  - a job queue for the 24-hour auto-confirm, the 60-minute no-show rule and reminders;
  - tasker sign-up and KYC;
  - payouts through Paystack Transfers;
  - operations endpoints for assigning, incidents and refunds.
- [ ] **Backend endpoints the dashboard is waiting for:** Team, Schedules and Invoices. The web app already uses their contracts, with sample data until they're live.
- [ ] **Web:** the operations console for the two of you, then the agency dashboard.
- [ ] **Real phones:** test on an iPhone and an Android phone (tap feedback, no zoom into inputs, notch and home-bar spacing, swipe-to-close sheets).

## 7. Operations ready before the first paying customer

- [ ] First zone cluster chosen (for example East Legon, Airport, Cantonments, Osu, Labone).
- [ ] 3–5 agencies and 20–30 vetted independent taskers signed in that cluster.
- [ ] A standby pool for no-shows.
- [ ] Who is on call for chat takeover, and when.
- [ ] Protection-fund share of commission, and the founding-cohort offer for agencies.
