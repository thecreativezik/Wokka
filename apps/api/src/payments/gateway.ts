import type { MomoNetwork, PaymentNextAction } from "@wokka/contracts";

/** Where a payment stands according to the provider. Maps onto payment_status in the database. */
export type GatewayStatus = "pending" | "succeeded" | "failed";

export interface ChargeResult {
  status: GatewayStatus;
  nextAction: PaymentNextAction | null;
  displayText: string | null;
  /** Provider's reason, kept for failures. */
  message: string | null;
}

export interface VerifyResult {
  status: GatewayStatus;
  amountPesewas: number;
  currency: string;
  feePesewas: number | null;
  paidAt: string | null;
  message: string | null;
  raw: unknown;
}

export interface MobileMoneyCharge {
  reference: string;
  amountPesewas: number;
  /** Ghana local format, e.g. 0551234987. */
  phone: string;
  network: MomoNetwork;
  email: string;
  metadata: Record<string, string>;
}

/** The payment provider (Paystack today). Kept behind this interface so tests can fake it. */
export interface PaymentGateway {
  chargeMobileMoney(charge: MobileMoneyCharge): Promise<ChargeResult>;
  submitOtp(reference: string, otp: string): Promise<ChargeResult>;
  verify(reference: string): Promise<VerifyResult>;
  /** True when a webhook really came from the provider. */
  verifyWebhook(rawBody: string, headers: Headers, now: Date): boolean;
}

/** The provider declined the request itself (bad number, unsupported network...). */
export class GatewayRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GatewayRejected";
  }
}
