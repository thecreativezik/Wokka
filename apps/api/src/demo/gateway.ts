import { GatewayRejected, type PaymentGateway } from "../payments/gateway";
import type { PaymentRecord } from "../store/types";

export interface DemoGatewayOptions {
  now: () => Date;
  approveAfterSeconds: number;
  /** Local format, e.g. 0200000000: always declined. */
  failingLocalPhone: string;
  otpCode: string;
  /** Reads the payment back from the database, so restarts don't lose pending demo payments. */
  lookup: (reference: string) => Promise<PaymentRecord | null>;
}

/**
 * Stands in for Paystack in demo mode. Mirrors the real flows: MTN/AirtelTigo get an
 * approve-on-phone prompt, Telecel asks for a code first, one number always fails, and a pending
 * payment succeeds a few seconds after it started. Fee is Paystack's 1.95%.
 */
export function createDemoGateway(o: DemoGatewayOptions): PaymentGateway {
  const approveText = `Demo: this payment approves itself in ${o.approveAfterSeconds} seconds.`;
  return {
    async chargeMobileMoney(charge) {
      if (charge.phone === o.failingLocalPhone) {
        return {
          status: "failed",
          nextAction: null,
          displayText: null,
          message: "Demo: declined by the network",
        };
      }
      if (charge.network === "telecel") {
        return {
          status: "pending",
          nextAction: "enter_otp",
          displayText: `Demo: enter the code ${o.otpCode}.`,
          message: null,
        };
      }
      return {
        status: "pending",
        nextAction: "approve_on_phone",
        displayText: approveText,
        message: null,
      };
    },

    async submitOtp(_reference, otp) {
      if (otp !== o.otpCode)
        throw new GatewayRejected(`Wrong code. In demo mode it's ${o.otpCode}.`);
      return {
        status: "pending",
        nextAction: "approve_on_phone",
        displayText: approveText,
        message: null,
      };
    },

    async verify(reference) {
      const p = await o.lookup(reference);
      if (!p) throw new GatewayRejected("Transaction reference not found.");
      const ready =
        o.now().getTime() - new Date(p.createdAt).getTime() >= o.approveAfterSeconds * 1000;
      const waiting = p.nextAction === "enter_otp" || !ready;
      const amount = p.amount.amount;
      return {
        status: waiting ? "pending" : "succeeded",
        amountPesewas: amount,
        currency: "GHS",
        feePesewas: waiting ? null : Math.round((amount * 195) / 10_000),
        paidAt: waiting ? null : o.now().toISOString(),
        message: waiting ? null : "Demo: approved",
        raw: { demo: true },
      };
    },

    verifyWebhook: () => false,
  };
}
