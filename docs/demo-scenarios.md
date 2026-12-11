# Demo scenarios

Source: the WhatsApp demo chat (`prototypes/whatsapp-flows/`), Dec 11 2026. The ops console's demo marketplace
seed (`POST /ops/demo/seed`) recreates these, so the console shows the same journeys as the WhatsApp prototype.
Times are Africa/Accra. "T" marks a template message.

## Cast

- **Customer:** Efua Owusu, Osu Short Lets.
- **Tasker:** Ama Mensah. **Standby:** Kojo Asante.
- **Support (staff):** Selorm.

## Reference job WK-48213

- **Where and when:** Osu flat, Sat 12 Dec 08:00.
- **Lines:** room × 3 (180), bathroom × 2 (80), kitchen × 1 (50), linen change × 2 (30), fridge × 1 (40), for a total of **GHS 380**.
- **Ama's share:** commission 17.5% (one-off individual) is GHS 66.50, which leaves Ama **GHS 313.50**. That's a GHS 25 transport advance plus a GHS 288.50 balance.

## Booker

1. **Happy path** (Wed 9 Dec to Sat 12 Dec)
   - Efua texts, then sends a voice note in English and Twi. The agent reads back 3 rooms, 2 bathrooms and a kitchen.
   - She sends a location pin, picks extras from a form (linen × 2, fridge), then picks the 08:00 slot from a list.
   - The quote is GHS 380, held until 15:11. She taps "Book and pay", gets an MTN prompt on 024•••1182, and approves it. Paid at 14:13.
   - The job is offered to 6 taskers. Ama accepts at 14:17 and Efua gets Ama's card.
   - Fri 18:00 T visit_reminder_customer. Efua taps "All good" and adds "caretaker Mr Tetteh will open", which reopens the 24-hour window.
   - Sat: live location at 07:20, check-in selfie at 07:56, 3 before photos at 08:02.
   - 11:35 completed with 3 after photos. Efua replies "Yes, all good" at 12:08.
   - She rates 5 stars from a list: "She even arranged the cushions. Very neat". She sets up a weekly schedule from 19 Dec and gets a receipt PDF. paid_out at 12:12.
2. **Telecel variant:** she picks "Telecel Cash" and the payment's next action is enter_otp. An SMS gives 482913, Efua types it, and the job is paid.
3. **Declined, then retried:** the MTN prompt isn't approved within 3 minutes and fails. Efua taps "Use another number" and sends 0244 908 316, her husband's. That prompt is approved and the job is paid. There are 2 payment rows: failed, then succeeded.
4. **Cancel before payment:** "Cancel" on the quote, then "Yes, cancel". The job is cancelled with nothing charged. Reason button: price_too_high.
5. **Handover**
   - Efua asks for GHS 250. The agent offers GHS 310 without extras (attempt 1).
   - Efua: "You people don't listen… let me talk to a real person". The handover reason is anger plus 2 failed attempts, assigned to Selorm.
   - Selorm replies by hand and offers GHS 350 as a first-booking discount, logged as an ops price adjustment.
   - Efua accepts. Selorm sends the payment prompt (pending) and hands the chat back to the agent.
6. **No-show**
   - Ama hasn't tapped "Leaving now" by 07:00. At 07:02 Kojo accepts from the standby pool.
   - Efua is told at 07:04 with Kojo's card, then gets a GHS 50 credit at 07:05. Kojo shares live location at 07:35.
   - Incident: no_show, resolved, "Replaced by a standby tasker".
7. **Quality**
   - At 11:52 Efua taps "Report a problem" and sends a photo of the shower glass: "soap marks… mirror is streaky". Issue kind: quality. The job is disputed and there's no payout.
   - At 12:30 she picks a free redo from a list. Ama sends a redo photo at 13:02, and Efua replies "Yes, all good".
   - The job is confirmed, the incident resolved, and the payout created.
8. **Silent customer:** Sat 17:30 T rate_visit_reminder gets no reply. Sun 11:35 T job_auto_confirmed. The job is confirmed with no rating, then paid_out.

## Worker

9. **Sign-up** (Mon 16 Nov to Mon 30 Nov)
   - Ama replies to a flyer. She gives KYC consent and her card number GHA-723918465-3, completes the KYC selfie link, and is verified.
   - Skills and zones form: cleaning and laundry; Osu, Labone and Airport.
   - Mobile money 0554 284 471 name check: AMA MENSAH matches.
   - Guarantor by voice note: Kwame Boateng, her uncle, 0244 615 902.
   - Police-check consent, then request_fingerprint_appointment creates an ops task. Ops book Thu 19 Nov 09:00 at Nima Divisional HQ.
   - Thu: fingerprinted at 09:24, supervised trial job at 11:00.
   - Fri 20 Nov T tasker_approved. She's active at standard level and gets an orientation (text plus a Twi voice note).
   - Mon 30 Nov T police_check_clear, with 4 of 5 clean jobs done.
10. **Job**
    - Wed 9 Dec T job_offer. Ama accepts at 14:17 and gets the exact pin.
    - Fri 18:00 T visit_reminder_tasker; she replies "Yes".
    - Sat: 06:30 morning check. 07:20 "Leaving now" plus live location. 07:21 GHS 25 advance paid.
    - Check-in selfie at 07:56, before photos at 08:04, after photos at 11:33, "Mark complete" at 11:35.
    - 12:12 payout notice: GHS 288.50 balance. Week total GHS 783.75 across 3 jobs (East Legon 297.00, Airport 173.25, Osu 313.50).
11. **Decline:** "Decline", with a reason from a list ("I'm busy then"). Another tasker accepts at 14:18.
12. **Missed morning check**
    - Last call at 06:50 gets no reply. At 07:01 the job goes to standby, and Ama gets strike 1 of 3. No advance was paid.
    - At 09:14 Ama sends a voice note about a power cut, and the strike is queued for ops review.
13. **Payout held:** at 11:55 Efua's report arrives; the job is disputed with no payout. Ama: "Yes, I'll go back". Redo photo at 12:58, confirmed at 13:05, balance paid.

## States the console must show

- whether the 24-hour window is open or closed on every chat;
- template versus free reply on each message;
- a message sent by a person versus the agent;
- a handover with its reason and owner;
- a payment attempt sequence (failed, then succeeded);
- an incident with evidence photos;
- a strike with its review state;
- background_checks status;
- effective access level with the reason for it.
