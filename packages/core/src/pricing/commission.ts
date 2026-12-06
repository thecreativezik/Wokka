import type { CommissionKind } from "@wokka/contracts";
import { DomainError } from "../errors";

/** Which commission rule applies: recurring contracts are cheapest so staying on-platform pays. */
export function commissionKindFor(job: {
  isRecurring: boolean;
  taskerAgencyId: string | null;
}): CommissionKind {
  if (job.isRecurring) return "recurring";
  return job.taskerAgencyId ? "one_off_agency" : "one_off_individual";
}

/**
 * Splits the all-in customer price into our commission and the supplier's payout.
 * Commission rounds half-up to whole pesewas; the payout gets the rest, so the parts always
 * add back to the price. A founding-cohort agency job carries zero commission.
 */
export function splitPrice(
  pricePesewas: number,
  rateBps: number,
  options: { foundingWaiver?: boolean } = {},
): { commissionPesewas: number; payoutPesewas: number } {
  if (!Number.isInteger(pricePesewas) || pricePesewas < 0) {
    throw new DomainError(
      "invalid_amount",
      "Price must be a whole, non-negative number of pesewas.",
    );
  }
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) {
    throw new DomainError("invalid_rate", "Commission must be between 0 and 10000 basis points.");
  }
  const commissionPesewas = options.foundingWaiver
    ? 0
    : Math.round((pricePesewas * rateBps) / 10_000);
  return { commissionPesewas, payoutPesewas: pricePesewas - commissionPesewas };
}
