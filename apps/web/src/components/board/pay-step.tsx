"use client";

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import type { MomoNetwork, Payment } from "@wokka/contracts";
import { useEffect, useRef, useState } from "react";
import { checkPayment, payForJob, sendPaymentCode, simulatePayment } from "@/lib/actions";
import { ghs, maskPhone } from "@/lib/format";
import { Spinner } from "../ui";

const NETWORKS: { value: MomoNetwork; label: string }[] = [
  { value: "mtn", label: "MTN" },
  { value: "telecel", label: "Telecel" },
  { value: "airteltigo", label: "AirtelTigo" },
];
const POLL_MS = 3000;
const GIVE_UP_MS = 3 * 60 * 1000;

const friendly = (code: string, message: string) =>
  code === "price_changed"
    ? "Prices have changed since you booked. Close this and book again to get the new price."
    : code === "payments_unavailable"
      ? "Mobile money payments are switched off right now. Your booking is saved; try again later."
      : code === "already_paid"
        ? "This booking is already paid."
        : message;

type Phase = "form" | "waiting" | "otp";

/**
 * Mobile money for a quoted job: send the prompt, then follow the payment until the network
 * confirms it. Telecel asks for a one-time code instead of an on-phone approval.
 */
export function PayStep({
  jobId,
  total,
  defaultPhone,
  testMode,
  onPaid,
}: {
  jobId: string;
  total: { amount: number };
  defaultPhone: string | null;
  testMode: boolean;
  onPaid: (info: { simulated: boolean }) => void;
}) {
  const [phone, setPhone] = useState(defaultPhone ? `0${defaultPhone.replace(/^\+233/, "")}` : "");
  const [network, setNetwork] = useState<MomoNetwork>("mtn");
  const [phase, setPhase] = useState<Phase>("form");
  const [payment, setPayment] = useState<Payment | null>(null);
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const paidRef = useRef(onPaid);
  paidRef.current = onPaid;

  // Follow a pending payment until it settles.
  useEffect(() => {
    if (phase !== "waiting" || !payment) return;
    const started = Date.now();
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (stop) return;
      const res = await checkPayment(payment.id);
      if (stop) return;
      if (!res.ok) {
        setFailure(res.message);
        setPhase("form");
        return;
      }
      const p = res.data;
      if (p.status === "succeeded") {
        paidRef.current({ simulated: false });
        return;
      }
      if (p.status === "failed") {
        setFailure(p.failureReason ?? "The payment didn't go through.");
        setPhase("form");
        return;
      }
      if (p.nextAction === "enter_otp") {
        setPayment(p);
        setPhase("otp");
        return;
      }
      if (Date.now() - started > GIVE_UP_MS) {
        setFailure(
          "We didn't hear back from your network. If you approved it, the booking updates on its own; otherwise try again.",
        );
        setPhase("form");
        return;
      }
      timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [phase, payment]);

  function settle(p: Payment) {
    setPayment(p);
    if (p.status === "succeeded") {
      onPaid({ simulated: false });
      return;
    }
    if (p.status === "failed") {
      setFailure(p.failureReason ?? "The payment didn't go through.");
      setPhase("form");
      return;
    }
    setPhase(p.nextAction === "enter_otp" ? "otp" : "waiting");
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setFieldError(null);
    setFailure(null);
    const res = await payForJob(jobId, phone, network);
    setPending(false);
    if (!res.ok) {
      if (res.fields?.phone) setFieldError(res.fields.phone);
      else if (res.code === "unsupported_phone") setFieldError(res.message);
      else setFailure(friendly(res.code, res.message));
      return;
    }
    settle(res.data);
  }

  async function submitOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!payment) return;
    setPending(true);
    setFieldError(null);
    const res = await sendPaymentCode(payment.id, otp.trim());
    setPending(false);
    if (!res.ok) {
      setFieldError(res.fields?.otp ?? res.message);
      return;
    }
    setOtp("");
    settle(res.data);
  }

  async function simulate() {
    setPending(true);
    const res = await simulatePayment(jobId);
    setPending(false);
    if (res.ok) onPaid({ simulated: true });
    else setFailure(res.message);
  }

  if (phase === "waiting") {
    return (
      <div className="callout" role="status" aria-live="polite">
        <div className="row">
          <Spinner dark />
          <p>Approve the prompt on {maskPhone(phone)}</p>
        </div>
        <p className="s">
          {payment?.displayText ??
            "Your network sent a payment request to this phone. Enter your mobile money PIN there."}{" "}
          This updates by itself.
        </p>
        <div className="row">
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => {
              setPhase("form");
              setPayment(null);
            }}
          >
            Use another number
          </button>
        </div>
      </div>
    );
  }

  if (phase === "otp") {
    return (
      <form onSubmit={submitOtp} className="flex flex-col gap-4" noValidate>
        <div className="callout">
          <p>
            Enter the code from {NETWORKS.find((n) => n.value === network)?.label ?? "your network"}
          </p>
          <p className="s">
            {payment?.displayText ?? `We sent a code to ${maskPhone(phone)} by SMS.`}
          </p>
        </div>
        <div className="field">
          <label className="label" htmlFor={`potp-${jobId}`}>
            Code
          </label>
          <input
            id={`potp-${jobId}`}
            className="input"
            inputMode="numeric"
            autoComplete="one-time-code"
            enterKeyHint="send"
            maxLength={8}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            aria-invalid={fieldError ? true : undefined}
          />
          {fieldError ? (
            <p className="field-error" role="alert">
              {fieldError}
            </p>
          ) : null}
        </div>
        <button
          type="submit"
          className="btn btn-primary btn-lg"
          disabled={pending || otp.length < 4}
          data-pending={pending || undefined}
        >
          {pending ? <Spinner /> : null}
          Confirm payment
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={pay} className="flex flex-col gap-4" noValidate>
      <div className="field">
        <label className="label" htmlFor={`momo-${jobId}`}>
          Mobile money number
        </label>
        <input
          id={`momo-${jobId}`}
          className="input"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          enterKeyHint="send"
          placeholder="024 123 4567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? `momo-err-${jobId}` : undefined}
        />
        {fieldError ? (
          <p className="field-error" id={`momo-err-${jobId}`} role="alert">
            {fieldError}
          </p>
        ) : (
          <p className="hint">We send a prompt to this phone. Enter your PIN there to pay.</p>
        )}
      </div>
      <div className="field">
        <span className="label" id={`net-${jobId}`}>
          Network
        </span>
        <SegmentedControl
          className="seg"
          value={network}
          onValueChange={(v) => v && setNetwork(v as MomoNetwork)}
          aria-labelledby={`net-${jobId}`}
        >
          <SegmentedControlIndicator />
          {NETWORKS.map((n) => (
            <SegmentedControlItem key={n.value} value={n.value}>
              {n.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      {failure ? (
        <div className="callout bad" role="alert">
          <p>Payment didn't go through</p>
          <p className="s">{failure}</p>
          {testMode ? (
            <div className="row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={simulate}
                disabled={pending}
              >
                Mark as paid (test mode)
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <button
        type="submit"
        className="btn btn-primary btn-lg"
        disabled={pending}
        data-pending={pending || undefined}
      >
        {pending ? (
          <>
            <Spinner />
            Sending the prompt
          </>
        ) : failure ? (
          `Try again · ${ghs(total)}`
        ) : (
          `Pay ${ghs(total)}`
        )}
      </button>
    </form>
  );
}

export const paidText = (simulated: boolean) =>
  simulated
    ? "Test mode: marked paid on this computer only. Real mobile money isn't connected yet."
    : "We're assigning a vetted tasker now.";
