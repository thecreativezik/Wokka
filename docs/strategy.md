# WhatsApp Tasker Marketplace: Strategy and Build Plan

Dec 3, 2026 · @Isaac

## Summary

Build a WhatsApp-first managed marketplace for recurring cleaning and laundry, aimed at short-let hosts and small businesses in a few Accra zones, then widen by category and zone. The idea holds up. Four of your starting assumptions need adjusting.

| Your starting assumption                                   | Recommendation                                                                  | Why                                                                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Pure marketplace: customer and tasker deal with each other | Managed marketplace: you set standards, hold payment and own dispute resolution | You already plan to hold funds and confirm jobs. Customers will hold you responsible either way.    |
| Taskers set the price                                      | You publish a rate card for standard jobs; quotes only for repairs              | A chat agent must give a price instantly. Customers cannot browse and compare profiles in WhatsApp. |
| Agencies handle vetting and problems                       | Agencies are liable in contract, but you run the incident process               | The customer texted your number. Forwarding them to an agency ends the relationship.                |
| WhatsApp, iMessage, Snapchat, Telegram                     | WhatsApp now, Telegram later, drop the other two                                | iMessage needs an Apple-approved provider and live agents. Snapchat has no open bot messaging API.  |

Three things to settle before writing much code:

- **Legal structure for holding money.** Holding a customer's payment for a third party can count as a regulated payment service in Ghana. See Payments.
- **Leakage on recurring contracts.** A business and an agency you introduce can cut you out after job one. Your fee model has to make staying worthwhile.
- **WhatsApp is no longer free at volume.** Meta began charging for replies on 1 October 2026. The cost is small but belongs in your unit economics.

## Business model

Run it as a managed marketplace: taskers and agencies stay independent, but you control price, quality standards, payment and disputes. The largest comparable, Urban Company in India, works this way, and [repeat users generated 83% of its transaction value in FY26](https://www.sharetribe.com/create/how-to-build-website-like-urbancompany.md). Open marketplaces where the two sides negotiate directly lose the repeat business, which is where the money is.

### Commission

A [blended take rate of 15-25%](https://www.sharetribe.com/create/how-to-build-marketplace-for-offering-home-cleaning/) is the working range for a new cleaning marketplace. TaskRabbit adds about 15% on top of the tasker's rate for the customer. Urban Company takes about 28% from professionals, which it can do because it supplies training and steady work.

| Job type                         | Suggested starting commission | Reasoning                                              |
| -------------------------------- | ----------------------------- | ------------------------------------------------------ |
| One-off job, individual tasker   | 15-20%                        | You supply the customer, vetting, payment and cover    |
| One-off job, agency tasker       | 10-15%                        | The agency carries vetting and supervision costs       |
| Recurring contract, any supplier | 8-10%                         | Lower rate makes leaving the platform save very little |

Show the customer one all-in price. Show the tasker the amount they will receive. Neither side should have to do the arithmetic.

### Agencies: charge nothing to join

Do not charge agencies a fee at the start. You need their supply more than they need you, and a fee gives them a reason to wait. The offer to them is simple: you fill their idle hours, you collect the money, and you pay fast.

- **Founding cohort:** zero commission on each agency's first 10 jobs, in exchange for fast response and feedback.
- **Agency agreement:** the agency stays liable for its staff, commits to a response time, and agrees not to take platform customers direct for 12 months.
- **Later revenue:** once agencies run their rosters through you, sell them a paid tier for dispatch, staff tracking and payouts. That is a year-two product.

One caution. Cleaning agencies already sell recurring contracts to businesses. They are your suppliers and also your competitors for the customers you most want. Target small agencies with 5-30 staff and spare capacity, not the established facility management firms.

### Business subscription

Keep pay-as-you-go free for businesses and sell a monthly plan on top. A business will not pay a subscription just to access a booking number. It will pay for things that reduce its risk and admin.

- Priority dispatch and a guaranteed replacement if a tasker does not show
- The same named tasker or team each visit
- One consolidated monthly invoice across all sites and services
- Dashboard access for several staff, with spend by site
- The lower recurring commission rate

Set the plan price after 10-15 business interviews. Ask what they pay now and what a missed clean costs them.

### A licensing point to check

Ghana's Labour Act requires a licence for any [private employment agency](https://dennislawgh.com/blog/private-employment-agencies-in-ghana-opportunities-legal-frameworks-and-how-to-avoid-scams), defined as a body that procures employment for workers or recruits workers for employers. Selling completed jobs is different from placing staff. Placing a full-time cleaner with a business starts to look like recruitment. Keep the product as jobs and service contracts, and confirm the line with a lawyer.

## Pricing

Set prices yourself for standard jobs and use quotes only where the work cannot be scoped in advance. Tasker-set pricing works on TaskRabbit because customers browse profiles and compare rates in an app. In a WhatsApp chat there is nothing to browse, so the agent needs one price to offer.

| Category                     | Who sets the price                 | How it is calculated                                           |
| ---------------------------- | ---------------------------------- | -------------------------------------------------------------- |
| Regular and deep cleaning    | You, from a rate card              | Rooms or floor area, service level, add-ons, zone              |
| Laundry and ironing          | You, from a rate card              | Per kilogram or per load, plus pickup                          |
| Repairs and maintenance      | Tasker quotes after seeing the job | Fixed call-out fee, then a quote the customer approves in chat |
| Business recurring contracts | You propose, supplier accepts      | Rate card with a volume discount, fixed for the contract term  |

How to build the rate card:

1. Collect price lists from 10-15 agencies and independent taskers in your launch zones.
2. Set each price near the middle of what you collect, then add your commission.
3. Let taskers set a minimum job value and the zones they will travel to. They keep control over which jobs they accept.
4. Review prices monthly against acceptance rates. If taskers decline a job type often, the price is too low.

The agent must read prices from the rate card and never generate them. A language model that invents a price creates a promise you then have to honour.

## Launch categories and target segments

Launch with two categories, cleaning and laundry, and add the other three once the first two run reliably. All five can be built into the product from the start. What gets staged is which ones you switch on.

| Order | Category                                            | Why here                                                  |
| ----- | --------------------------------------------------- | --------------------------------------------------------- |
| 1     | Regular cleaning, homes and small business premises | Recurring, easy to price, largest supply                  |
| 2     | Laundry and ironing, pickup or on-site              | Recurring, pairs with cleaning for short-let hosts        |
| 3     | Deep, move-in and post-construction cleaning        | Higher ticket, same suppliers, one-off                    |
| 4     | AC servicing                                        | Predictable job, needed a few times a year, easy upsell   |
| 5     | Plumbing and electrical repairs                     | Needs diagnosis and parts; hardest to price and guarantee |

### Who buys these services most

Commercial premises are the biggest buyers of contract cleaning worldwide, at [about half of industry revenue](https://www.researchandmarkets.com/reports/5748329/contract-cleaning-services-market-size-share-and), led by corporate offices, healthcare and hospitality. Your assumption that businesses want recurring contracts is correct for cleaning and laundry. It is wrong for repairs, which are irregular and urgent.

The large buyers in Accra are not your first customers. Banks, hospitals, malls and large offices already buy from facility management firms through tenders, with supervisors on site and 30-90 day payment terms. A two-person startup cannot fund or win those yet.

Start with businesses too small for a facility management contract but with a steady need:

| Segment                               | Pattern of demand                           | Why it fits chat                                            |
| ------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| Short-let hosts and property managers | Clean and laundry after every checkout      | "Checkout tomorrow at 11, unit 3" is a natural text message |
| Small offices and co-working spaces   | Fixed weekly schedule                       | Set once, then exceptions by message                        |
| Clinics, pharmacies, salons, gyms     | Daily or several times a week               | Owner-managed, already runs on WhatsApp                     |
| Restaurants and cafés                 | Daily cleaning, periodic deep cleans, linen | High frequency, hygiene matters to the owner                |
| Estate and apartment managers         | Common areas plus referrals to residents    | One account opens a whole building                          |

Short-let hosts are the best first segment. Accra has roughly 2,800 to 4,200 active short-term rental listings depending on the tracker ([AirDNA](https://www.airdna.co/vacation-rental-data/app/gh), [BNBCalc](https://www.bnbcalc.com/markets/gh/accra)), and the count is growing. Each one needs both of your first two categories, on a schedule tied to bookings, and a bad clean costs the host a review.

### Existing players

Several app-based home service platforms already operate in Accra, including [Brafie](https://apps.apple.com/my/app/brafie/id1616671692), [Ayuda](https://mobile.ghanaweb.com/blogs/tednewsghana/Ayuda-App-Officially-Launched-to-Bridge-Service-Gaps-and-Tackle-Unemployment-10883), [Bizella](https://www.myjoyonline.com/beyond-word-of-mouth-bizellas-bid-to-build-trust-in-ghanas-services-market/) and HandyTradie. None is dominant after years of attempts. That suggests the hard part is reliable supply and repeat use. WhatsApp removes the download barrier but does not solve reliability by itself.

## Trust and operations

You own every incident, whether the tasker came from an agency or signed up alone. Agencies reduce your vetting workload and carry liability in contract. They do not remove your responsibility in the customer's eyes.

### Vetting independent taskers

| Step           | What you check                                 | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity       | Ghana Card is real and belongs to this person  | Card number plus live selfie through a KYC provider such as [Smile ID](https://usesmileid.com/countries/ghana), [Dojah](https://dojah.io/blog/ghana-card-verification-api) or [Sumsub](https://sumsub.com/newsroom/sumsub-launches-ghana-non-doc-i); the NIA also offers [a verification app for small businesses](https://www.graphic.com.gh/news/general-news/nia-develops-mobile-app-for-individuals-and-small-businesses-to-verify-ghana-card-identities.html) |
| Payout account | Mobile money name matches the ID name          | Name lookup before the first payout                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Guarantor      | One or two people who vouch and can be reached | Guarantor's Ghana Card and phone, confirmed by a call                                                                                                                                                                                                                                                                                                                                                                                                              |
| Record         | Police clearance for anyone entering homes     | Certificate uploaded in chat, checked by you                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Skill          | They can do the job to standard                | Reference call, photos of past work, then a supervised trial job                                                                                                                                                                                                                                                                                                                                                                                                   |

Use graduated access. New taskers start on lower-value daytime jobs with someone present. Key-holding, unattended and business-contract jobs unlock after a set number of clean completions.

### During every job

- Tasker confirms the evening before and again when leaving, with a location share.
- Arrival check-in with a selfie. The customer gets the tasker's name and photo in advance.
- Before and after photos sent in chat.
- Customer confirms completion, which releases payment.

### When things go wrong

| Problem          | Immediate response                                                             | Consequence                                                                                     |
| ---------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| No-show          | If no confirmation 60 minutes before, the job goes to a standby tasker         | Customer gets a credit; tasker gets a strike and repays any advance; three strikes ends access  |
| Poor quality     | Customer sends photos within 24 hours; free redo first                         | Payment held until resolved; repeat cases lower the tasker's job priority                       |
| Damage           | Payout frozen; photos and statements from both sides; decision within 48 hours | Paid from the tasker's held earnings first, then your protection fund, up to a stated cap       |
| Theft allegation | Tasker suspended at once; customer helped to file a police report              | Tasker's verified identity shared with police; agency notified and liable where one is involved |

Build a protection fund from a small share of every commission until volume justifies an insurance policy. Publish the cap in your terms so customers know the limit before they book.

Vet customers too. Taskers, many of them women working alone, are going into strangers' premises. Collect payment up front, keep a customer rating, and let taskers decline or report an address.

### Compliance

You will hold ID documents, addresses and photos of people's homes. Any organisation processing personal data in Ghana must [register with the Data Protection Commission](https://dataprotection.org.gh/registration/). Store the KYC result and a reference, not the ID images, wherever the provider allows.

## Payments

Collect the full amount by mobile money before the job, hold it, and pay the tasker after the customer confirms. Your instinct is right. The legal structure behind it needs care.

### The regulatory point

Holding money that belongs to someone else is regulated in Ghana under the Payment Systems and Services Act. The Bank of Ghana's [Notice No. 43 of 6 November 2026](https://www.graphic.com.gh/business/business-news/new-bog-directive-payment-service-providers-cannot-hold-merchant-funds.html) tightened this for licensed payment providers, requiring merchant funds to sit in segregated settlement accounts. The direction of regulation is clear.

| Structure                    | What it means                                                                                  | Regulatory position                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| You are the seller           | The customer buys the service from you. You subcontract the tasker and pay them as a supplier. | The money is your revenue. No third-party funds are held.                               |
| Pure marketplace with escrow | The customer contracts with the tasker. You hold the customer's money in between.              | May count as a payment service. Needs a licence or a licensed partner's escrow product. |

The first structure is simpler and matches the managed model. It also makes you responsible for the service, which you effectively are already. Take this to a fintech lawyer before launch. I am not a lawyer, and this is the one decision that is expensive to reverse.

### Money flow

1. The agent quotes the price and sends a mobile money payment prompt in chat.
2. Payment lands in your account through a licensed processor. The job is confirmed only after payment.
3. A fixed transport advance goes to the tasker when they confirm they are on the way.
4. The customer confirms completion. If they say nothing for 24 hours and raise no issue, the job auto-confirms.
5. The balance, less commission, goes to the tasker's or agency's mobile money wallet the same day.

Make the transport advance a fixed cedi amount by zone, not a percentage. Offer it from the first job only to agency taskers, and to independents after three completed jobs. An advance to an unproven tasker is the easiest money to lose.

Processor split-payment features send the supplier's share straight to them at settlement, so they cannot hold funds until confirmation. Collect into your own account and pay out through the transfers API instead.

### Costs per job

Using [Paystack's published Ghana pricing](https://paystack.com/gh/pricing) as the example: 1.95% on collections, GHS 1 per mobile money payout, next-working-day settlement. The 1% e-levy on transfers [was abolished in April 2025](https://www.ey.com/en_gl/technical/tax-alerts/ghanas-parliament-amends-tax-laws-following-the-2025-budget-statement-presentation).

| Item, on an illustrative GHS 300 job at 15% commission | GHS    |
| ------------------------------------------------------ | ------ |
| Customer pays                                          | 300.00 |
| Your commission                                        | 45.00  |
| Collection fee, 1.95%                                  | -5.85  |
| Two payouts, advance and balance                       | -2.00  |
| Left to cover messaging, AI, support, protection fund  | 37.15  |

Next-day settlement means same-day payouts come out of your own float. Budget for a few days of payouts in working capital.

### Businesses

Start businesses on prepayment or a mobile money wallet or card on file. Offer monthly invoicing only to verified companies with a track record. Invoiced customers pay in 30 days while taskers expect payment in one. That gap grows with every contract you win.

## Channels and platform rules

Build on the official WhatsApp Business Platform, add Telegram later, and leave iMessage and Snapchat out.

| Channel  | Can you build this on it?                                                                                                                                                                                  | Recommendation                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| WhatsApp | Yes, through the Cloud API                                                                                                                                                                                 | Launch channel                                                      |
| Telegram | Yes, the bot API is open                                                                                                                                                                                   | Add after launch; small extra effort if the core is channel-neutral |
| iMessage | Only through [Apple Messages for Business](https://register.apple.com/resources/messages/messaging-documentation/faq), which requires an Apple-approved provider and does not approve bot-only deployments | Skip                                                                |
| Snapchat | No open bot messaging API; its [messaging API](https://developers.snap.com/api/marketing-api/Public-Profile-API/Messaging) is for brands contacting creators, behind an allowlist                          | Skip                                                                |

### WhatsApp rules that affect the design

**Your agent is allowed.** Since January 2026 Meta bans general-purpose AI assistants on the business platform. A bot that handles bookings and support for your own service [remains permitted](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/). Keep the agent strictly on your services. If it starts answering general questions, it drifts toward the banned category.

**The 24-hour window.** You can reply freely for 24 hours after a user's last message. Outside that window you may only send pre-approved templates. Job offers to taskers, reminders and recurring-visit notices are all business-initiated, so each needs an approved template and the recipient's opt-in.

**Messages now cost money.** Per [Meta's pricing page](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), from 1 October 2026:

| Message type                                       | Cost for Ghana (Rest of Africa rate)                        |
| -------------------------------------------------- | ----------------------------------------------------------- |
| Free-form replies inside the 24-hour window        | First 1,000 a month per number free, then about $0.004 each |
| Utility templates such as job offers and reminders | About $0.004 each, always charged                           |
| Marketing templates                                | About $0.0225 each                                          |
| Conversations started from a click-to-WhatsApp ad  | Free for up to 7 days                                       |

Rates are from [third-party tables of Meta's October 2026 rate card](https://whautomate.com/whatsapp-pricing-updates); confirm against the official card. A booking with 20-30 outbound messages costs roughly $0.10. That is small, but the 1,000 free messages cover only about 40 bookings a month.

**Do not use Meta's own Business Agent.** It is billed at roughly 4-5 US cents per message. Run your own agent and send its replies as ordinary service messages.

**Use the official API only.** Unofficial libraries that automate a normal WhatsApp account get numbers banned, and the number is your whole storefront.

### Design for how people in Accra use WhatsApp

- **Voice notes.** Many customers and most taskers will send audio. The agent must transcribe and understand it, including Twi, Ga and Pidgin mixed with English.
- **Location pins and photos.** Ask for a pin instead of a typed address, and a photo of the space or the fault.
- **Buttons and in-chat forms.** Use them for choices and confirmations so people tap instead of type.

## Getting supply and demand faster

Sign supply in two or three zones first, then bring demand to exactly those zones. Reliability depends on density. A tasker crossing Accra in traffic for one job arrives late or declines.

You asked to treat all of Accra as the launch market. Brand it as Accra, but switch zones on one at a time as each reaches enough taskers. A sensible first cluster is where short-lets and small offices concentrate, such as East Legon, Airport, Cantonments, Osu and Labone.

### Supply

- **Small agencies first.** Jiji alone lists [several hundred commercial cleaning ads in Accra](https://jiji.com.gh/accra-metropolitan/cleaning-services/commercial). Add the GhanaYello and BusinessGhana directories and Instagram. Message 50, expect 10 conversations, sign 3-5.
- **Ask for idle capacity, not the whole roster.** "Send us the staff you have free on which days" is an easy yes.
- **Trade associations.** The [Contract Cleaners Association of Ghana and the IFMA Ghana chapter](https://www.myjoyonline.com/reimagining-progress-why-ghana-must-invest-in-cleaning-and-facilities-management-industry/) reach many operators at once.
- **Independents through referral.** Pay a tasker a bonus when someone they refer completes five jobs. Good cleaners know other good cleaners.
- **Sign-up inside WhatsApp in under 10 minutes.** Taskers with existing customers will not fill in long forms.
- **Pay fast.** Same-day payout is your strongest recruiting message in a market used to waiting.

Target for the first zone cluster: 3-5 agencies plus 20-30 vetted independents before you take a paying customer.

### Demand

- **Short-let hosts.** They gather in host WhatsApp and Facebook groups, and property managers control many units each. Offer a discounted first turnover clean.
- **Founder-led sales to 20 pilot businesses.** Walk into co-working spaces, clinics, salons and estate offices in your zones. Sell the first 20 yourself to learn the objections.
- **Click-to-WhatsApp ads.** They open the chat directly, and Meta does not charge for messages in those conversations for up to seven days.
- **QR codes and wa.me links.** Stickers in serviced apartments, estate notice boards and reception desks. Scanning opens the chat with a pre-filled message.
- **Taskers as a channel.** Give each tasker a referral link for their existing private customers. They earn on those jobs and you gain the customer.
- **Your own audience.** Your talks to entrepreneur audiences put you in front of the small business owners you want. Demo a live booking on stage.

## Product scope

The product is four surfaces: the customer chat, the tasker chat, an operations console for the two of you, and web dashboards. The operations console matters most and is the one founders usually leave until last.

### The AI agent

An AI agent from day one is the right call for two founders. Build it so the language model handles conversation and your code handles every decision that costs money.

- **The model does:** understanding messages and voice notes, asking for missing details, explaining options, tone.
- **Code does:** prices, availability, matching, payment, refunds, strikes. The model calls these as tools and reports the result.
- **Human takeover:** either founder can step into any chat from the console. The agent hands over on disputes, safety issues, anger, or anything it cannot resolve in two attempts.
- **Review:** read every conversation for the first 100 jobs. That is where you find what the agent gets wrong.

### Customer flow

1. Customer messages the number by text or voice note.
2. Agent identifies the service and asks only what the rate card needs: location pin, size, date and time, extras.
3. Agent quotes one price and a time slot.
4. Customer accepts and pays by mobile money prompt.
5. System offers the job to matched taskers; first acceptance wins.
6. Customer receives the tasker's name, photo and arrival time.
7. Job runs with check-in and photos.
8. Customer confirms and rates. Agent offers to make it recurring.

### Tasker flow

1. Sign-up in chat: ID, selfie, skills, zones, payout number, guarantor.
2. Approval after vetting, with a short orientation message.
3. Job offers arrive as messages with place, time and pay. Tap to accept.
4. Reminders, check-in, photos and completion all happen in chat.
5. Payout notice with a running total of the week's earnings.

### Dashboards

| Surface            | Who                | What it does                                                                 | When                  |
| ------------------ | ------------------ | ---------------------------------------------------------------------------- | --------------------- |
| Operations console | You two            | Live jobs, chat takeover, vetting queue, disputes, payouts, rate card editor | First build           |
| Business dashboard | Business customers | Sites, schedules, team access, invoices, spend                               | Second build          |
| Agency dashboard   | Agencies           | Roster, assign staff to jobs, earnings by staff member                       | Second build          |
| Customer page      | Individuals        | History and receipts                                                         | Second build, minimal |
| Tasker page        | Independents       | Earnings and documents                                                       | Later; chat covers it |

Log in to every dashboard with a one-time code sent to the user's WhatsApp. No passwords. All records live in your own database; WhatsApp only carries the messages.

## Build plan

Build the full product, but release it in gated stages. A fuller build and a careful launch do not conflict. The gates below stop you scaling a problem.

### Architecture

Suggested stack for two people building with AI tools: Postgres with row-level security for data and auth (Supabase fits), a web framework with serverless functions for webhooks and dashboards (Next.js on Vercel fits), a job queue for reminders and timed releases, and a language model API with speech-to-text.

&#91;embedded content: system architecture · users, channels, backend, outside services\]

Every message and dashboard action passes through one backend, which is the only part that talks to the AI model, database, KYC provider and payment processor.

Two rules that save rework later:

- **Channel-neutral core.** WhatsApp is an adapter. The booking engine never knows which channel a message came from, so Telegram is a small addition.
- **Jobs are a state machine.** Requested, quoted, paid, assigned, in progress, completed, confirmed, paid out, plus disputed and cancelled. Every transition is logged and every message hangs off a job.

### Phases

Durations are estimates for two founders working with AI coding tools.

1. **Foundations, weeks 1-2.** Legal advice on the payment structure and employment agency question. Meta business verification and a dedicated number. Payment processor and KYC accounts. Data Protection Commission registration. Ten interviews on each side. First rate card. Agency agreement drafted.
2. **Core build, weeks 2-6.** Data model and job state machine. WhatsApp webhook and message templates submitted for approval. Booking agent with voice notes. Rate card engine. Collection and payout. Tasker sign-up and dispatch. Operations console.
3. **Closed pilot, weeks 6-9.** Cleaning and laundry only, one zone cluster, 3-5 agencies, 20-30 independents, 10 businesses plus people you know. Gate to pass: 50 completed jobs, 90% started on time, under 5% disputed, agent finishing 70% of bookings without takeover.
4. **Fuller product, weeks 9-14.** Recurring schedules. Business accounts with multiple sites and team members. Business and agency dashboards. Ratings on both sides. Published protection policy. Deep cleaning and AC servicing switched on. Gate to pass: 30% of customers rebook within 30 days.
5. **Scale across Accra, from week 14.** New zones as each reaches tasker density. Repairs category. Business subscription plan. Telegram. Invoicing for verified companies.

Start Meta verification and template approval in week 1. They run on Meta's timeline, not yours.

## Risks and open decisions

| Risk                              | Why it matters                                                      | Mitigation                                                                                       |
| --------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Customers and suppliers go direct | Recurring contracts are the easiest to take off-platform            | Low recurring commission, replacement guarantee, invoicing and cover that only exist on-platform |
| Unreliable supply                 | One no-show loses a business customer                               | Zone density, standby pool, strikes, fast pay for reliable taskers                               |
| A serious incident early          | Theft or harm in the first months can end the brand                 | Strict vetting, graduated access, protection fund, clear incident process                        |
| Platform dependence               | Meta can change price or policy, as it did twice in 2026            | Channel-neutral core, own database, Telegram as a second channel                                 |
| Payment regulation                | Holding third-party funds without the right structure               | Legal advice before launch; seller-of-record model or licensed partner                           |
| Working capital                   | Same-day payouts against next-day settlement and invoiced customers | Prepayment by default; cap invoiced exposure                                                     |
| Agent errors                      | A wrong price or promise becomes your cost                          | Prices from code only, human takeover, full review of early chats                                |

### Decisions for you

- [ ] Seller of record or escrow marketplace? Take both options to a lawyer.
- [ ] Which zone cluster goes first?
- [ ] Starting commission for each job type, and the founding-cohort offer.
- [ ] Transport advance amounts by zone, and who qualifies.
- [ ] Protection cap per incident, and the share of commission that funds it.
- [ ] Product name and the WhatsApp display name, needed for Meta verification.
- [ ] Who is on call for chat takeover, and during which hours.

## Sources

- [Meta: Pricing on the WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [WhAutomate: WhatsApp per-message rates by country, October 2026](https://whautomate.com/whatsapp-pricing-updates)
- [TechCrunch: WhatsApp bars general-purpose chatbots](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/)
- [Apple: Messages for Business FAQ](https://register.apple.com/resources/messages/messaging-documentation/faq)
- [Snap: Public Profile messaging API](https://developers.snap.com/api/marketing-api/Public-Profile-API/Messaging)
- [Sharetribe: How to build a home cleaning marketplace](https://www.sharetribe.com/create/how-to-build-marketplace-for-offering-home-cleaning/)
- [Sharetribe: How to build a website like Urban Company](https://www.sharetribe.com/create/how-to-build-website-like-urbancompany.md)
- [Paystack Ghana pricing](https://paystack.com/gh/pricing)
- [Graphic Online: Bank of Ghana directive on merchant funds](https://www.graphic.com.gh/business/business-news/new-bog-directive-payment-service-providers-cannot-hold-merchant-funds.html)
- [EY: Ghana abolishes the e-levy](https://www.ey.com/en_gl/technical/tax-alerts/ghanas-parliament-amends-tax-laws-following-the-2025-budget-statement-presentation)
- [Dennislaw: Private employment agencies in Ghana](https://dennislawgh.com/blog/private-employment-agencies-in-ghana-opportunities-legal-frameworks-and-how-to-avoid-scams)
- [Data Protection Commission: Registration](https://dataprotection.org.gh/registration/)
- [AirDNA: Ghana short-term rental data](https://www.airdna.co/vacation-rental-data/app/gh)
- [BNBCalc: Accra market](https://www.bnbcalc.com/markets/gh/accra)
- [Research and Markets: Contract cleaning services market](https://www.researchandmarkets.com/reports/5748329/contract-cleaning-services-market-size-share-and)

Some figures come from search summaries of these pages, not a full read of each. Check the regulatory and pricing items against the originals before relying on them.
