import { z } from "zod";
import { Id, IsoDateTime, Money } from "./common";
import { PaymentStatus } from "./enums";

/**
 * What the payer has to do next while a payment is pending:
 * - approve_on_phone: approve the prompt the network sent to their phone (usually within 3 minutes)
 * - enter_otp: type the code the network sent them into POST /payments/:paymentId/otp
 */
export const PaymentNextAction = z.enum(["approve_on_phone", "enter_otp"]);
export type PaymentNextAction = z.infer<typeof PaymentNextAction>;

/**
 * GET /payments/:paymentId — poll this every few seconds after paying. Once status is
 * "succeeded" the job is `paid` (refetch it). On "failed" show failureReason and offer to retry.
 */
export const Payment = z.object({
  id: Id,
  jobId: Id.nullable(),
  status: PaymentStatus,
  amount: Money,
  nextAction: PaymentNextAction.nullable(),
  /** Text from the network to show the payer, e.g. "Approve the prompt on your phone". */
  displayText: z.string().nullable(),
  failureReason: z.string().nullable(),
  paidAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type Payment = z.infer<typeof Payment>;

/** POST /payments/:paymentId/otp */
export const SubmitPaymentOtpBody = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, "Enter the code from your network"),
});
export type SubmitPaymentOtpBody = z.infer<typeof SubmitPaymentOtpBody>;
