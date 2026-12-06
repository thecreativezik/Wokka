"use client";

import { PopoverClose, PopoverTitle } from "@ui-sdk/react/popover";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { toast } from "@ui-sdk/react/toast";
import type { AppConfig, DemoJobAction, JobDetail } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  cancelBooking,
  confirmAndRate,
  loadJob,
  reportProblem,
  runDemoAction,
} from "@/lib/actions";
import {
  dayRel,
  dayShort,
  daysBetween,
  firstName,
  ghs,
  inTime,
  localDate,
  localTime,
} from "@/lib/format";
import { CANCELLABLE, progress, timeRange } from "@/lib/jobs";
import { Avatar, Spinner, StarIcon, StatusBadge, XIcon } from "../ui";
import { PAID_TEXT, PayStep } from "./pay-step";

type Props = {
  jobId: string;
  today: string;
  userPhone: string | null;
  demo: AppConfig["demo"];
  close: () => void;
};

/** Everything about one visit: progress, tasker, photos, price, and what the business can do next. */
export function JobPanel({ jobId, today, userPhone, demo, close }: Props) {
  const router = useRouter();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "pay" | "cancel" | "issue">("view");

  useEffect(() => {
    let live = true;
    loadJob(jobId).then((res) => {
      if (!live) return;
      if (res.ok) setJob(res.data);
      else setError(res.message);
    });
    return () => {
      live = false;
    };
  }, [jobId]);

  const done = (message: string, description?: string) => {
    toast.success(message, description ? { description } : undefined);
    close();
    router.refresh();
  };

  if (error) {
    return (
      <>
        <Head title="Couldn't load this visit" onClose={close} />
        <div className="pop-body">
          <div className="callout bad">
            <p>{error}</p>
          </div>
        </div>
      </>
    );
  }
  if (!job) return <PanelSkeleton onClose={close} />;

  const date = localDate(job.scheduledStart);
  const tasker = firstName(job.tasker?.name);
  const before = job.photos.filter((p) => p.kind === "before");
  const after = job.photos.filter((p) => p.kind !== "before");
  const noShow = job.incidents.find((i) => i.kind === "no_show");

  return (
    <>
      <Head
        kicker={`${dayRel(date, today)}${Math.abs(daysBetween(today, date)) <= 1 ? ` · ${dayShort(date)}` : ""} · ${timeRange(job)}`}
        title={job.category.name}
        sub={`${job.site.name} · Ref ${job.ref}`}
        onClose={close}
      />
      <div className="pop-body">
        <div>
          <StatusBadge job={job} />
        </div>

        {noShow ? (
          <div className="callout warn">
            <p>{noShow.outcome ?? "We're replacing your tasker"}</p>
            <p className="s">{noShow.description}</p>
          </div>
        ) : null}

        {mode === "pay" && job.total ? (
          <div>
            <p className="sec-h">Pay to confirm this booking</p>
            <PayStep
              jobId={job.id}
              total={job.total}
              defaultPhone={userPhone}
              demo={demo}
              onPaid={() => done("Paid. Booking confirmed.", PAID_TEXT)}
            />
          </div>
        ) : mode === "cancel" ? (
          <CancelForm
            job={job}
            onBack={() => setMode("view")}
            onDone={() => done("Booking cancelled")}
          />
        ) : mode === "issue" ? (
          <IssueForm
            job={job}
            onBack={() => setMode("view")}
            onDone={() =>
              done(
                "Problem reported",
                `We've held ${tasker || "the tasker"}'s pay. Wokka support will message you on WhatsApp within the hour.`,
              )
            }
          />
        ) : (
          <Actions
            job={job}
            setMode={setMode}
            onRated={() => done(`Thanks. ${tasker || "Your tasker"} gets paid today.`)}
          />
        )}

        {demo && mode === "view" ? (
          <DemoControls
            job={job}
            onChange={(next) => {
              setJob(next);
              router.refresh();
            }}
          />
        ) : null}

        <div>
          <p className="sec-h">Progress</p>
          <ol className="steps">
            {progress(job).map((s) => (
              <li key={s.title} className="step" data-state={s.state}>
                <i />
                <div>
                  <p>{s.title}</p>
                  {s.sub ? <span>{s.sub}</span> : null}
                </div>
              </li>
            ))}
          </ol>
        </div>

        {job.tasker ? (
          <div>
            <p className="sec-h">Tasker</p>
            <div className="flex items-center gap-3">
              <Avatar name={job.tasker.name} photoUrl={job.tasker.photoUrl} size="lg" />
              <div>
                <p className="font-extrabold">{job.tasker.name}</p>
                <p className="text-xs text-ink-3">
                  Ghana Card verified
                  {job.arrivedAt ? ` · checked in at ${localTime(job.arrivedAt)}` : ""}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {before.length || after.length ? (
          <div>
            <p className="sec-h">{after.length ? "Photos" : "Before photos"}</p>
            <div className="photos">
              {[...after, ...before].map((p) => (
                <figure key={p.id}>
                  {/* biome-ignore lint/performance/noImgElement: short-lived signed URLs */}
                  <img
                    src={p.url}
                    alt={`${p.kind === "before" ? "Before" : p.kind === "after" ? "After" : "Problem"} photo, ${localTime(p.takenAt)}`}
                    loading="lazy"
                  />
                  <figcaption>
                    {p.kind === "before" ? "Before" : p.kind === "after" ? "After" : "Problem"} ·{" "}
                    {localTime(p.takenAt)}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <p className="sec-h">Price</p>
          <dl className="lines">
            {job.lines.map((l) => (
              <div key={l.rateItemId}>
                <dt>
                  {l.description}
                  {l.quantity !== 1 ? ` × ${l.quantity}` : ""}
                </dt>
                <dd>{ghs(l.total)}</dd>
              </div>
            ))}
            <div className="tot">
              <dt>Total</dt>
              <dd>{ghs(job.total)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-ink-4">
            Fixed price from the Wokka rate card. Nothing extra on the day.
          </p>
        </div>
      </div>
    </>
  );
}

function Actions({
  job,
  setMode,
  onRated,
}: {
  job: JobDetail;
  setMode: (m: "pay" | "cancel" | "issue") => void;
  onRated: () => void;
}) {
  const [rating, setRating] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tasker = firstName(job.tasker?.name) || "your tasker";

  async function rate(n: number) {
    setRating(n);
    setError(null);
    const res = await confirmAndRate(job.id, n);
    if (res.ok) onRated();
    else {
      setRating(null);
      setError(res.message);
    }
  }

  if (job.status === "quoted") {
    return (
      <div className="callout warn">
        <p>Pay to confirm this booking</p>
        <p className="s">A vetted tasker is assigned as soon as it's paid.</p>
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={() => setMode("pay")}>
            Pay {ghs(job.total)}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setMode("cancel")}>
            Cancel booking
          </button>
        </div>
      </div>
    );
  }
  if (job.status === "completed") {
    return (
      <div className="callout warn">
        <p>How did {tasker} do?</p>
        <p className="s">
          Rating confirms the job and releases {tasker}'s pay.
          {job.autoConfirmAt ? ` It confirms itself ${inTime(job.autoConfirmAt)}.` : ""}
        </p>
        <div className="row">
          <fieldset className="stars m-0 border-0 p-0">
            <legend className="sr-only">Rate {tasker}</legend>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className="star"
                data-on={rating !== null && n <= rating ? "" : undefined}
                disabled={rating !== null}
                onClick={() => rate(n)}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
              >
                <StarIcon />
              </button>
            ))}
          </fieldset>
          {rating !== null ? <Spinner dark /> : null}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setMode("issue")}
            disabled={rating !== null}
          >
            Report a problem
          </button>
        </div>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  if (job.status === "in_progress") {
    return (
      <div className="callout">
        <p>{tasker[0]?.toUpperCase() + tasker.slice(1)} is working now.</p>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("issue")}>
            Report a problem
          </button>
        </div>
      </div>
    );
  }
  if (CANCELLABLE.includes(job.status)) {
    return (
      <div className="callout">
        <p className="s">
          {job.status === "paid"
            ? "We're matching a vetted tasker in your zone."
            : `${firstName(job.tasker?.name) || "Your tasker"} confirms the evening before, and again when leaving.`}
        </p>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("cancel")}>
            Cancel booking
          </button>
        </div>
      </div>
    );
  }
  if (job.status === "disputed") {
    const open = job.incidents.find((i) => i.kind !== "no_show" && i.status !== "resolved");
    return (
      <div className="callout bad">
        <p>Under review. {firstName(job.tasker?.name) || "The tasker"}'s pay is on hold.</p>
        {open ? <p className="s">{open.description}</p> : null}
      </div>
    );
  }
  if (job.status === "confirmed" || job.status === "paid_out") {
    return (
      <div className="callout ok">
        <p>Done{job.rating ? `. You rated it ${job.rating.score} of 5.` : "."}</p>
      </div>
    );
  }
  if (job.status === "cancelled") {
    return (
      <div className="callout">
        <p className="s">This booking was cancelled.</p>
      </div>
    );
  }
  return null;
}

const CANCEL_REASONS = ["Plans changed", "Booked by mistake", "Found someone else", "Other"];

function CancelForm({
  job,
  onBack,
  onDone,
}: {
  job: JobDetail;
  onBack: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState(CANCEL_REASONS[0] as string);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    const res = await cancelBooking(job.id, reason);
    setPending(false);
    if (res.ok) onDone();
    else
      setError(
        res.code === "cancel_needs_refund"
          ? `${res.message} Message Wokka support on WhatsApp and we'll cancel and refund it for you.`
          : res.message,
      );
  }

  return (
    <div className="callout">
      <p>Cancel this booking?</p>
      <div className="field">
        <span className="label" id={`cr-${job.id}`}>
          Why are you cancelling?
        </span>
        <SegmentedControl
          className="seg"
          value={reason}
          onValueChange={(v) => v && setReason(v)}
          aria-labelledby={`cr-${job.id}`}
          style={{ gridAutoFlow: "row", gridTemplateColumns: "1fr 1fr" }}
        >
          <SegmentedControlIndicator />
          {CANCEL_REASONS.map((r) => (
            <SegmentedControlItem key={r} value={r}>
              {r}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={submit}
          disabled={pending}
          data-pending={pending || undefined}
          data-tone="danger"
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

const ISSUE_KINDS = [
  { value: "quality", label: "Not done well" },
  { value: "damage", label: "Damage" },
  { value: "theft", label: "Missing item" },
  { value: "other", label: "Other" },
] as const;

function IssueForm({
  job,
  onBack,
  onDone,
}: {
  job: JobDetail;
  onBack: () => void;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<(typeof ISSUE_KINDS)[number]["value"]>("quality");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (text.trim().length < 10) {
      setError("Tell us a little more about what went wrong.");
      return;
    }
    setPending(true);
    setError(null);
    const res = await reportProblem(job.id, kind, text.trim());
    setPending(false);
    if (res.ok) onDone();
    else setError(res.fields?.description ?? res.message);
  }

  return (
    <form className="callout" onSubmit={submit} noValidate>
      <p>What went wrong?</p>
      <SegmentedControl
        className="seg"
        value={kind}
        onValueChange={(v) => v && setKind(v as typeof kind)}
        aria-label="Kind of problem"
        style={{ gridAutoFlow: "row", gridTemplateColumns: "1fr 1fr" }}
      >
        <SegmentedControlIndicator />
        {ISSUE_KINDS.map((k) => (
          <SegmentedControlItem key={k.value} value={k.value}>
            {k.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <div className="field">
        <label className="label" htmlFor={`issue-${job.id}`}>
          Details
        </label>
        <textarea
          id={`issue-${job.id}`}
          className="input"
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
          <p className="hint">
            We hold the tasker's pay while we look into it, and reply on WhatsApp within the hour.
          </p>
        )}
      </div>
      <div className="row">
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

export function Head({
  kicker,
  title,
  sub,
}: {
  kicker?: string;
  title: string;
  sub?: string;
  onClose?: () => void;
}) {
  return (
    <header className="pop-head">
      <div className="min-w-0">
        {kicker ? <p className="pop-k">{kicker}</p> : null}
        <PopoverTitle>{title}</PopoverTitle>
        {sub ? <p className="s">{sub}</p> : null}
      </div>
      <PopoverClose className="icon-btn" aria-label="Close">
        <XIcon />
      </PopoverClose>
    </header>
  );
}

function PanelSkeleton(_: { onClose: () => void }) {
  return (
    <>
      <header className="pop-head" aria-busy="true">
        <div className="flex flex-1 flex-col gap-2">
          <span className="sk" style={{ width: 140, height: 12 }} />
          <span className="sk" style={{ width: 200, height: 20 }} />
          <span className="sk" style={{ width: 160, height: 12 }} />
        </div>
        <PopoverClose className="icon-btn" aria-label="Close">
          <XIcon />
        </PopoverClose>
      </header>
      <div className="pop-body">
        <span className="sk" style={{ width: "100%", height: 76, borderRadius: 12 }} />
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="sk" style={{ width: `${70 - i * 6}%`, height: 14 }} />
        ))}
      </div>
    </>
  );
}

const DEMO_STEPS: Partial<Record<JobDetail["status"], { action: DemoJobAction; label: string }[]>> =
  {
    paid: [{ action: "assign", label: "Assign a tasker" }],
    assigned: [
      { action: "check_in", label: "Tasker checks in" },
      { action: "no_show", label: "Simulate a no-show" },
    ],
    in_progress: [{ action: "complete", label: "Tasker finishes" }],
    completed: [{ action: "auto_confirm", label: "Let it confirm itself" }],
  };

/** Demo mode only: stand in for the tasker and ops to move a visit through its life. */
function DemoControls({ job, onChange }: { job: JobDetail; onChange: (j: JobDetail) => void }) {
  const [pending, setPending] = useState<DemoJobAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const steps = DEMO_STEPS[job.status];
  if (!steps) return null;
  async function run(action: DemoJobAction) {
    setPending(action);
    setError(null);
    const res = await runDemoAction(job.id, action);
    setPending(null);
    if (res.ok) onChange(res.data);
    else setError(res.message);
  }
  return (
    <div className="demo-box">
      <p className="t">Demo controls</p>
      <p className="s">Play the tasker's part to see the next step of this visit.</p>
      <div className="row">
        {steps.map((st) => (
          <button
            key={st.action}
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={pending !== null}
            data-pending={pending === st.action || undefined}
            onClick={() => run(st.action)}
          >
            {pending === st.action ? <Spinner dark /> : null}
            {st.label}
          </button>
        ))}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
