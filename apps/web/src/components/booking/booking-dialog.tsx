"use client";

/**
 * "Book a visit": a checkout-style dialog. Finished steps fold into summary rows you can reopen;
 * the open step expands below them; the total and the next action stay in the footer.
 */

import {
  type createDialogController,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { toast } from "@ui-sdk/react/toast";
import type { AppConfig, Site } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ghs } from "@/lib/format";
import { CheckIcon, XIcon } from "../ui";
import {
  ask,
  type BookingPayload,
  dayPhrase,
  hintFor,
  inOutcome,
  type Rules,
  STEPS,
  useFlow,
} from "./flow";
import { NextButton, PaymentScreen, StepBody } from "./steps";

export type BookController = ReturnType<typeof createDialogController<BookingPayload>>;
export const PAID_TEXT = "We're assigning a vetted tasker now.";

type Props = {
  controller: BookController;
  sites: Site[];
  businessId: string;
  today: string;
  userPhone: string | null;
  demo: AppConfig["demo"];
  rules: Rules;
};

export function BookingDialog(p: Props) {
  const router = useRouter();
  return (
    <Dialog
      controller={p.controller}
      presentation="auto"
      onOpenChange={(open) => {
        // A booking made but not paid waits on the board, so show it there.
        if (!open) router.refresh();
      }}
    >
      <DialogBackdrop className="bk-backdrop" />
      <DialogContent<BookingPayload> className="bk-dialog" initialFocus="content">
        {(state) =>
          state.payload ? (
            <Body
              key={`${state.payload.siteId ?? ""}|${state.payload.date ?? ""}`}
              payload={state.payload}
              {...p}
            />
          ) : null
        }
      </DialogContent>
    </Dialog>
  );
}

function Close() {
  return (
    <DialogClose className="icon-btn bk-x" aria-label="Close">
      <XIcon />
    </DialogClose>
  );
}

function Body({
  payload,
  controller,
  sites,
  businessId,
  today,
  userPhone,
  demo,
  rules,
}: Props & { payload: BookingPayload }) {
  const router = useRouter();
  const f = useFlow({ sites, payload, today, rules, businessId, userPhone });
  const { pay, b } = f;

  useEffect(() => {
    if (pay.phase !== "paid") return;
    const t = setTimeout(() => {
      toast.success("Paid. Booking confirmed.", { description: PAID_TEXT });
      controller.close();
      router.refresh();
    }, 2600);
    return () => clearTimeout(t);
  }, [pay.phase, controller, router]);

  if (!b.bookable.length)
    return (
      <div className="bk-solo">
        <Close />
        <div className="bk-intro">
          <DialogTitle className="bk-q">Book a visit</DialogTitle>
          <p className="bk-hint">None of your sites can be booked yet.</p>
        </div>
        <div className="callout warn">
          <p>We're confirming which zone your sites are in.</p>
          <p className="s">We'll message you on WhatsApp as soon as they're ready to book.</p>
        </div>
      </div>
    );

  if (inOutcome(pay))
    return (
      <div className="bk-solo bk-solo-center">
        <Close />
        <PaymentScreen
          pay={pay}
          phone={f.phone}
          network={f.network}
          demo={demo}
          Title={DialogTitle}
          total={pay.job?.total ?? b.quote.quote?.total}
          summary={`${b.category?.name} at ${b.siteObj?.name}, ${dayPhrase(b.date, today)} at ${b.hour}`}
        />
      </div>
    );

  const q = b.quote.quote;
  // Once it's booked, the details are fixed: pay for this booking, or close and it waits on the board.
  const locked = !!pay.job;
  return (
    <>
      <header className="st-head">
        <div className="st-head-tx">
          <DialogTitle className="st-title">Book a visit</DialogTitle>
          <p className="st-sub">Fixed price, paid by mobile money.</p>
        </div>
        <Close />
      </header>

      <ol className="st-list">
        {STEPS.map((s, i) => {
          const open = i === f.at;
          const seen = i <= f.reached;
          const state = open ? "now" : seen ? "done" : "todo";
          const editable = !open && seen && !locked;
          return (
            <li key={s.key} className="st-item" data-state={state}>
              <button
                type="button"
                className="st-row"
                aria-expanded={open}
                disabled={!editable}
                onClick={() => f.go(i)}
              >
                <span className="st-mark" aria-hidden="true">
                  {state === "done" ? <CheckIcon size={12} /> : i + 1}
                </span>
                <span className="st-row-t">{open ? ask(f, i) : s.title}</span>
                {!open && seen ? (
                  <>
                    <span className="st-row-v">{f.values[i]}</span>
                    {editable ? <span className="st-edit">Change</span> : <span />}
                  </>
                ) : null}
              </button>
              <div className="st-panel" data-open={open || undefined} inert={!open || undefined}>
                <div className="st-panel-in">
                  {seen ? (
                    <div className="st-panel-body">
                      <p className="bk-hint">{hintFor(f, i)}</p>
                      <StepBody f={f} i={i} today={today} demo={demo} />
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <footer className="st-foot">
        <div className="st-total" aria-live="polite">
          <span>{q && f.at > 0 ? "Total" : "Service"}</span>
          <b data-stale={(f.at > 0 && b.quote.pending) || undefined}>
            {q && f.at > 0 ? ghs(q.total) : (b.category?.name ?? "Choose one")}
          </b>
        </div>
        <NextButton f={f} className="st-next" />
      </footer>
    </>
  );
}
