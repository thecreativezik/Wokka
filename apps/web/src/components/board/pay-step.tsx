"use client";

/**
 * Mobile money for a booking that's already made: send the prompt, then follow the payment until
 * the network confirms it. It uses the same fields and screens as the "Book a visit" dialog.
 */

import type { AppConfig, MomoNetwork } from "@wokka/contracts";
import { useEffect, useRef, useState } from "react";
import { ghs } from "@/lib/format";
import { localPhone, usePay } from "../booking/flow";
import { MomoFields, PaymentScreen } from "../booking/steps";
import { Spinner } from "../ui";

export { PAID_TEXT } from "../booking/booking-dialog";

export function PayStep({
  jobId,
  total,
  defaultPhone,
  demo,
  onPaid,
}: {
  jobId: string;
  total: { amount: number };
  defaultPhone: string | null;
  demo: AppConfig["demo"];
  onPaid: () => void;
}) {
  const pay = usePay("");
  const [phone, setPhone] = useState(localPhone(defaultPhone));
  const [network, setNetwork] = useState<MomoNetwork>("mtn");
  const paid = useRef(onPaid);
  paid.current = onPaid;
  useEffect(() => {
    if (pay.phase === "paid") paid.current();
  }, [pay.phase]);

  if (pay.phase === "waiting" || pay.phase === "otp" || (pay.phase === "sending" && pay.payment))
    return (
      <div className="bk-inline">
        <PaymentScreen
          pay={pay}
          phone={phone}
          network={network}
          demo={demo}
          Title="p"
          total={total}
        />
      </div>
    );

  const busy = pay.phase === "sending";
  return (
    <form
      className="bk-sections"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        pay.pay(jobId, phone, network);
      }}
    >
      <MomoFields
        pay={pay}
        phone={phone}
        setPhone={setPhone}
        network={network}
        setNetwork={setNetwork}
        demo={demo}
      />
      <button
        type="submit"
        className="btn btn-primary btn-lg"
        disabled={busy || phone.replace(/\D/g, "").length < 9}
        data-pending={busy || undefined}
      >
        {busy ? <Spinner /> : null}
        {busy
          ? "Sending the prompt"
          : pay.error
            ? `Try again · ${ghs(total)}`
            : `Pay ${ghs(total)}`}
      </button>
    </form>
  );
}
