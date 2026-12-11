"use client";

/** The contents of each booking step, and the payment screens that follow. */

import type { AppConfig, MomoNetwork } from "@wokka/contracts";
import { useEffect, useId, useRef, useState } from "react";
import { dayLong, dayRel, ghs, maskPhone } from "@/lib/format";
import { CheckIcon, Spinner } from "../ui";
import { type Flow, NETWORKS, type Pay, unitLabel } from "./flow";
import { DayStrip, NetworkPick, Qty, TimeGrid } from "./parts";

type Demo = AppConfig["demo"];

const BLURB: Record<string, string> = {
  cleaning_regular: "Rooms, bathrooms and kitchen, plus optional extras.",
  laundry: "Washed, dried, folded and ironed, with pickup.",
};

/** A section label with the current answer on the right. */
function Head({ label, value }: { label: string; value?: string }) {
  return (
    <div className="bk-head">
      <h3>{label}</h3>
      {value ? <span>{value}</span> : null}
    </div>
  );
}

function Problem({ title, text }: { title: string; text: string }) {
  // Errors often land below the fold of a long step: bring them into view.
  const ref = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll again when the message changes
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [text]);
  return (
    <div ref={ref} className="callout bad" role="alert">
      <p>{title}</p>
      <p className="s">{text}</p>
    </div>
  );
}

export function ServiceStep({ f }: { f: Flow }) {
  const { b } = f;
  if (b.catalogueError)
    return <Problem title="We couldn't load the rate card" text={b.catalogueError} />;
  if (!b.cats.length) return <span className="sk" style={{ height: 152, borderRadius: 12 }} />;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
    <div className="bk-opts" role="group" aria-label="Service">
      {b.cats.map((c) => {
        const main = c.items.find((i) => !i.isAddon);
        return (
          <button
            key={c.code}
            type="button"
            aria-pressed={b.category?.code === c.code}
            className="bk-opt"
            onClick={() => b.setCode(c.code)}
          >
            <span className="bk-radio" aria-hidden="true">
              <CheckIcon size={12} />
            </span>
            <span className="bk-opt-tx">
              <b>{c.name}</b>
              <span>{BLURB[c.code] ?? c.description}</span>
            </span>
            {main ? (
              <span className="bk-opt-end">
                {ghs(main.unitPrice)} <span>{unitLabel(main)}</span>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function WhenStep({ f, today }: { f: Flow; today: string }) {
  const { b } = f;
  const rel = dayRel(b.date, today);
  const end = `${String(Number(b.hour.slice(0, 2)) + 3).padStart(2, "0")}:00`;
  return (
    <div className="bk-sections">
      {b.bookable.length > 1 ? (
        <section className="bk-section">
          <Head label="Site" />
          {/* biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset */}
          <div className="bk-opts" data-kind="site" role="group" aria-label="Site">
            {b.bookable.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={b.site === s.id}
                className="bk-opt"
                onClick={() => b.setSite(s.id)}
              >
                <span className="bk-radio" aria-hidden="true">
                  <CheckIcon size={12} />
                </span>
                <span className="bk-opt-tx">
                  <b>{s.name}</b>
                  <span>{s.zone?.name}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}
      <section className="bk-section">
        <Head
          label="Day"
          value={/^(Today|Tomorrow)$/.test(rel) ? `${rel}, ${dayLong(b.date)}` : dayLong(b.date)}
        />
        <DayStrip days={b.days} value={b.date} onChange={b.setDate} today={today} label="Day" />
      </section>
      <section className="bk-section">
        <Head label="Start time" value={`${b.hour} to ${end}`} />
        <TimeGrid
          date={b.date}
          today={today}
          value={b.hour}
          onChange={b.setHour}
          label="Start time"
          rules={b.rules}
        />
      </section>
    </div>
  );
}

export function DetailsStep({ f }: { f: Flow }) {
  const { b } = f;
  if (!b.category) return <span className="sk" style={{ height: 220, borderRadius: 12 }} />;
  const base = b.category.items.filter((i) => !i.isAddon);
  const extras = b.category.items.filter((i) => i.isAddon);
  const sum = (list: typeof base) =>
    list.reduce((n, i) => n + i.unitPrice.amount * (b.qty[i.id] ?? 0), 0);
  return (
    <div className="bk-sections">
      <section className="bk-section">
        <Head
          label={b.category.code.startsWith("laundry") ? "Laundry" : "Rooms"}
          value={ghs({ amount: sum(base) })}
        />
        <div className="bk-group">
          {base.map((i) => (
            <Qty key={i.id} item={i} value={b.qty[i.id] ?? 0} onChange={(v) => b.setItem(i, v)} />
          ))}
        </div>
      </section>
      {extras.length ? (
        <section className="bk-section">
          <Head label="Extras" value={sum(extras) ? ghs({ amount: sum(extras) }) : "Optional"} />
          <div className="bk-group">
            {extras.map((i) => (
              <Qty key={i.id} item={i} value={b.qty[i.id] ?? 0} onChange={(v) => b.setItem(i, v)} />
            ))}
          </div>
        </section>
      ) : null}
      {b.quote.error ? <Problem title="We couldn't price this" text={b.quote.error} /> : null}
    </div>
  );
}

/** Mobile money number and network, with the field and payment errors. */
export function MomoFields({
  pay,
  phone,
  setPhone,
  network,
  setNetwork,
  demo,
}: {
  pay: Pay;
  phone: string;
  setPhone: (v: string) => void;
  network: MomoNetwork;
  setNetwork: (n: MomoNetwork) => void;
  demo: Demo;
}) {
  const id = useId();
  return (
    <section className="bk-section">
      <div className="bk-head">
        <label htmlFor={id}>Mobile money number</label>
      </div>
      <input
        id={id}
        className="input bk-phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        enterKeyHint="done"
        placeholder="024 123 4567"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        aria-invalid={pay.fieldError ? true : undefined}
        aria-describedby={pay.fieldError ? `${id}-err` : undefined}
      />
      {pay.fieldError ? (
        <p className="field-error" id={`${id}-err`} role="alert">
          {pay.fieldError}
        </p>
      ) : null}
      <NetworkPick value={network} onChange={setNetwork} />
      {pay.error ? <Problem title="Payment didn't go through" text={pay.error} /> : null}
      {demo ? (
        <p className="bk-note">
          Demo: no money moves. It approves itself after about {demo.approvePaymentAfterSeconds}{" "}
          seconds. {maskPhone(demo.failingPaymentPhone)} shows a failure; Telecel asks for code{" "}
          {demo.paymentOtpCode}.
        </p>
      ) : null}
    </section>
  );
}

export function ReviewStep({ f, demo }: { f: Flow; demo: Demo }) {
  const { b, pay } = f;
  const q = b.quote.quote;
  return (
    <div className="bk-sections">
      {pay.job ? (
        <div className="callout">
          <p>Booked as {pay.job.ref}. Pay now to confirm it.</p>
          <p className="s">If you close this, the booking waits on your board until it's paid.</p>
        </div>
      ) : null}
      <dl className="lines bk-lines">
        {q?.lines.map((l) => (
          <div key={l.rateItemId}>
            <dt>
              {l.description.replace(/, per room$/i, "")}
              {l.quantity !== 1 ? <span className="bk-mult"> × {l.quantity}</span> : null}
            </dt>
            <dd>{ghs(l.total)}</dd>
          </div>
        ))}
        <div className="tot">
          <dt>Total</dt>
          <dd>{ghs(q?.total)}</dd>
        </div>
      </dl>
      <MomoFields
        pay={pay}
        phone={f.phone}
        setPhone={f.setPhone}
        network={f.network}
        setNetwork={f.setNetwork}
        demo={demo}
      />
    </div>
  );
}

export function StepBody({ f, i, today, demo }: { f: Flow; i: number; today: string; demo: Demo }) {
  if (i === 0) return <ServiceStep f={f} />;
  if (i === 1) return <WhenStep f={f} today={today} />;
  if (i === 2) return <DetailsStep f={f} />;
  return <ReviewStep f={f} demo={demo} />;
}

/** Continue, Review, or Pay, depending on the step. */
export function NextButton({ f, className = "" }: { f: Flow; className?: string }) {
  const busy = f.pay.phase === "booking" || f.pay.phase === "sending";
  const q = f.b.quote.quote;
  if (f.at < 3)
    return (
      <button
        type="button"
        className={`btn btn-primary btn-lg ${className}`}
        disabled={!f.canNext}
        onClick={f.next}
      >
        {f.at === 2 ? "Review" : "Continue"}
      </button>
    );
  return (
    <button
      type="button"
      className={`btn btn-primary btn-lg ${className}`}
      disabled={!q || busy || f.phone.replace(/\D/g, "").length < 9}
      data-pending={busy || undefined}
      onClick={f.payNow}
    >
      {busy ? <Spinner /> : null}
      {busy
        ? f.pay.phase === "booking"
          ? "Booking"
          : "Sending the prompt"
        : f.pay.error
          ? `Try again · ${ghs(q?.total)}`
          : `Pay ${ghs(q?.total)}`}
    </button>
  );
}

/**
 * Waiting for approval, the Telecel code, or the confirmation. `summary` names the visit on the
 * confirmation; leave it out where the visit is already on screen.
 */
export function PaymentScreen({
  pay,
  phone,
  network,
  demo,
  Title,
  summary,
  total,
}: {
  pay: Pay;
  phone: string;
  network: MomoNetwork;
  demo: Demo;
  Title: React.ElementType;
  summary?: string;
  total: { amount: number } | null | undefined;
}) {
  const [code, setCode] = useState("");
  const id = useId();
  if (pay.phase === "paid")
    return (
      <div className="bk-outcome" role="status">
        <span className="bk-tick">
          <CheckIcon size={24} />
        </span>
        <Title className="bk-outcome-title">You're booked</Title>
        <p className="bk-outcome-s">
          {summary ? `${summary}. ` : ""}
          {pay.job ? `Ref ${pay.job.ref}.` : ""}
        </p>
        <ol className="bk-next">
          <li data-done="">Paid {ghs(total)} by mobile money</li>
          <li>A vetted tasker accepts, usually within minutes</li>
          <li>They confirm the evening before and check in with a selfie</li>
          <li>You get before and after photos, then rate the visit</li>
        </ol>
      </div>
    );
  if (pay.phase === "otp" || (pay.phase === "sending" && pay.payment?.nextAction === "enter_otp"))
    return (
      <form
        className="bk-outcome"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          pay.otp(code);
        }}
      >
        <Title className="bk-outcome-title">
          Enter the code from {NETWORKS.find((n) => n.value === network)?.label ?? "your network"}
        </Title>
        <p className="bk-outcome-s">
          {pay.payment?.displayText ?? `We sent a one-time code to ${maskPhone(phone)} by SMS.`}
        </p>
        <input
          id={id}
          className="input bk-otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="send"
          maxLength={8}
          aria-label="Code"
          placeholder={demo?.paymentOtpCode}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          aria-invalid={pay.fieldError ? true : undefined}
        />
        {pay.fieldError ? (
          <p className="field-error" role="alert">
            {pay.fieldError}
          </p>
        ) : null}
        <button
          type="submit"
          className="btn btn-primary btn-lg"
          disabled={code.length < 4 || pay.phase === "sending"}
          data-pending={pay.phase === "sending" || undefined}
        >
          {pay.phase === "sending" ? <Spinner /> : null}
          Confirm payment
        </button>
      </form>
    );
  return (
    <div className="bk-outcome" role="status" aria-live="polite">
      <div className="bk-phone-art" aria-hidden="true">
        <span />
      </div>
      <Title className="bk-outcome-title">Check your phone</Title>
      <p className="bk-outcome-s">
        {pay.payment?.displayText ??
          `We sent a request for ${ghs(total)} to ${maskPhone(phone)}. Enter your mobile money PIN to approve it.`}{" "}
        This updates by itself.
      </p>
      {demo ? (
        <div
          className="bk-bar"
          style={{ ["--d" as string]: `${demo.approvePaymentAfterSeconds}s` }}
        >
          <i />
        </div>
      ) : null}
      <button type="button" className="btn btn-quiet bk-restart" onClick={pay.restart}>
        Use another number
      </button>
    </div>
  );
}
