"use client";

/** Pieces of the visit drawer: rating, the cancel and report forms, demo steps, price, photos, tasker. */

import type { JobDetail } from "@wokka/contracts";
import { useId, useState } from "react";
import { Avatar, CheckIcon, Spinner, StarIcon } from "@/components/ui";
import { ghs, localTime } from "@/lib/format";
import {
  CANCEL_REASONS,
  cancel,
  ISSUE_KINDS,
  type IssueKind,
  photoLabel,
  rate,
  report,
  useDemo,
  who,
} from "./visit";

/** Rating 1–5 confirms the visit. */
export function Stars({ job, onRated }: { job: JobDetail; onRated: (n: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = who(job);
  return (
    <div className="vp-stars-wrap">
      <fieldset className="vp-stars">
        <legend className="sr-only">Rate {name}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className="vp-star"
            data-on={picked !== null && n <= picked ? "" : undefined}
            disabled={picked !== null}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={async () => {
              setPicked(n);
              setError(null);
              const r = await rate(job, n);
              if (r.ok) onRated(n);
              else {
                setPicked(null);
                setError(r.message);
              }
            }}
          >
            <StarIcon />
          </button>
        ))}
        {picked !== null ? <Spinner dark /> : null}
      </fieldset>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Chips<T extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  items: readonly { value: T; label: string }[];
  label: string;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
    <div className="vp-chips" role="group" aria-label={label}>
      {items.map((i) => (
        <button
          key={i.value}
          type="button"
          className="vp-chip"
          aria-pressed={i.value === value}
          onClick={() => onChange(i.value)}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function CancelPane({
  job,
  onBack,
  onDone,
}: {
  job: JobDetail;
  onBack: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<string>(CANCEL_REASONS[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="vp-pane">
      <Chips
        label="Why are you cancelling?"
        value={reason}
        onChange={setReason}
        items={CANCEL_REASONS.map((r) => ({ value: r, label: r }))}
      />
      <p className="vp-muted">
        {job.status === "quoted"
          ? "Nothing has been paid, so there's nothing to refund."
          : "You get a full refund to the number you paid from."}
      </p>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="vp-row">
        <button
          type="button"
          className="btn btn-primary"
          data-tone="danger"
          disabled={pending}
          data-pending={pending || undefined}
          onClick={async () => {
            setPending(true);
            setError(null);
            const e = await cancel(job, reason);
            setPending(false);
            if (e) setError(e);
            else onDone();
          }}
        >
          {pending ? <Spinner /> : null}Cancel booking
        </button>
        <button type="button" className="btn btn-quiet" onClick={onBack} disabled={pending}>
          Keep it
        </button>
      </div>
    </div>
  );
}

export function IssuePane({
  job,
  onBack,
  onDone,
}: {
  job: JobDetail;
  onBack: () => void;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<IssueKind>("quality");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  return (
    <form
      className="vp-pane"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        const err = await report(job, kind, text);
        setPending(false);
        if (err) setError(err);
        else onDone();
      }}
    >
      <Chips label="Kind of problem" value={kind} onChange={setKind} items={ISSUE_KINDS} />
      <div className="vp-field">
        <label className="vp-label" htmlFor={id}>
          What happened?
        </label>
        <textarea
          id={id}
          className="input vp-text"
          placeholder="For example: the bathroom wasn't cleaned and the bins weren't emptied."
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={error ? true : undefined}
        />
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : (
          <p className="vp-muted">
            We hold {who(job)}'s pay while we look into it, and reply on WhatsApp within the hour.
          </p>
        )}
      </div>
      <div className="vp-row">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={pending}
          data-pending={pending || undefined}
        >
          {pending ? <Spinner /> : null}Send report
        </button>
        <button type="button" className="btn btn-quiet" onClick={onBack} disabled={pending}>
          Back
        </button>
      </div>
    </form>
  );
}

/** Demo mode only: play the tasker's part to move the visit on. */
export function DemoBar({ job, onChange }: { job: JobDetail; onChange: (j: JobDetail) => void }) {
  const d = useDemo(job, onChange);
  if (!d.steps.length) return null;
  return (
    <div className="vp-demo">
      <p>
        <b>Demo</b> Play the tasker's part
      </p>
      <div className="vp-row">
        {d.steps.map((s) => (
          <button
            key={s.action}
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={d.pending !== null}
            data-pending={d.pending === s.action || undefined}
            onClick={() => d.run(s.action)}
          >
            {d.pending === s.action ? <Spinner dark /> : null}
            {s.label}
          </button>
        ))}
      </div>
      {d.error ? (
        <p className="field-error" role="alert">
          {d.error}
        </p>
      ) : null}
    </div>
  );
}

export function Price({ job }: { job: JobDetail }) {
  return (
    <dl className="lines vp-lines">
      {job.lines.map((l) => (
        <div key={l.rateItemId}>
          <dt>
            {l.description.replace(/, per room$/i, "")}
            {l.quantity !== 1 ? <span className="vp-mult"> × {l.quantity}</span> : null}
          </dt>
          <dd>{ghs(l.total)}</dd>
        </div>
      ))}
      <div className="tot">
        <dt>Total</dt>
        <dd>{ghs(job.total)}</dd>
      </div>
    </dl>
  );
}

export const linesSummary = (job: JobDetail) =>
  job.lines
    .map((l) => {
      const name = l.description
        .replace(/^Standard clean, per room$/i, "Rooms")
        .replace(/, per room$/i, "");
      return l.quantity !== 1 ? `${name} × ${l.quantity}` : name;
    })
    .join(", ");

export function Photos({
  photos,
  className = "",
}: {
  photos: JobDetail["photos"];
  className?: string;
}) {
  if (!photos.length) return null;
  return (
    <div className={`vp-photos ${className}`}>
      {photos.map((p) => (
        <figure key={p.id}>
          {/* biome-ignore lint/performance/noImgElement: short-lived signed URLs */}
          <img
            src={p.url}
            alt={`${photoLabel(p.kind)} photo, ${localTime(p.takenAt)}`}
            loading="lazy"
          />
          <figcaption>
            {photoLabel(p.kind)} · {localTime(p.takenAt)}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function TaskerRow({ job }: { job: JobDetail }) {
  if (!job.tasker) return null;
  return (
    <div className="vp-tasker">
      <Avatar name={job.tasker.name} photoUrl={job.tasker.photoUrl} size="lg" />
      <div className="min-w-0">
        <p className="vp-tasker-n">{job.tasker.name}</p>
        <p className="vp-muted">
          <CheckIcon size={12} /> Ghana Card verified
          {job.arrivedAt ? ` · checked in at ${localTime(job.arrivedAt)}` : ""}
        </p>
      </div>
    </div>
  );
}
