import { z } from "zod";

/**
 * What each setting may be set to. The console sends raw JSON values; these keep them sane.
 * Keys not listed here can't be edited.
 */
const wholeNumber = (min: number, max: number) => z.number().int().min(min).max(max);

export const SETTING_RULES: Record<string, z.ZodType> = {
  "booking.min_lead_minutes": wholeNumber(0, 7 * 24 * 60),
  "booking.max_days_ahead": wholeNumber(1, 365),
  "booking.earliest_start_hour": wholeNumber(0, 23),
  "booking.latest_start_hour": wholeNumber(0, 23),
  "quote.hold_minutes": wholeNumber(5, 24 * 60),
  "jobs.auto_confirm_hours": wholeNumber(1, 7 * 24),
  "dispatch.no_show_cutoff_minutes": wholeNumber(10, 24 * 60),
  "vetting.clean_jobs_for_unattended": wholeNumber(0, 100),
  "vetting.police_check_valid_months": wholeNumber(1, 60),
  "vetting.retention_months": wholeNumber(1, 120),
  "strikes.expiry_days": wholeNumber(1, 730),
  "strikes.suspend_at": wholeNumber(1, 20),
  "credits.no_show_pesewas": wholeNumber(0, 1_000_000),
  "fund.share_of_commission_bps": wholeNumber(0, 10_000),
  "switch.dispatch_paused": z.boolean(),
  "switch.dispatch_paused_zones": z.array(z.uuid()).max(100),
  "switch.payouts_paused": z.boolean(),
  "switch.signups_paused": z.boolean(),
  "switch.agent_off": z.boolean(),
};

/** What each kill switch does today, and who may flip it. */
export const CONTROL_INFO: Record<
  string,
  { capability: string; enforced: boolean; effect: string }
> = {
  "switch.dispatch_paused": {
    capability: "controls.dispatch",
    enforced: true,
    effect: "No tasker can be assigned or swapped in anywhere. Jobs already assigned carry on.",
  },
  "switch.dispatch_paused_zones": {
    capability: "controls.dispatch",
    enforced: true,
    effect: "No tasker can be assigned in the listed zones.",
  },
  "switch.payouts_paused": {
    capability: "controls.payouts",
    enforced: false,
    effect:
      "Payouts are queued but not sent yet (tasker transfers aren't built). This will hold them once they are.",
  },
  "switch.signups_paused": {
    capability: "controls.signups",
    enforced: true,
    effect: "New businesses can't sign up. Tasker sign-up isn't built yet.",
  },
  "switch.agent_off": {
    capability: "controls.agent",
    enforced: false,
    effect:
      "The WhatsApp agent isn't built yet. Once it is, people answer every chat while this is on.",
  },
};
