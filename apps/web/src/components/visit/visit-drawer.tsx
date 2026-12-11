"use client";

/**
 * The visit drawer: a full-height side panel (a bottom sheet on phones) for one visit. What's next
 * sits on top in a tinted card; the tasker, photos, progress and price follow; the action that moves
 * the visit on is pinned in the footer. Paying, cancelling and reporting open as pages inside it.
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
import type { AppConfig, JobDetail } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dayRel, dayShort, daysBetween, ghs, localDate } from "@/lib/format";
import { progress, timeRange } from "@/lib/jobs";
import { PAID_TEXT, PayStep } from "../board/pay-step";
import { ChevronLeft, StatusBadge, XIcon } from "../ui";
import { CancelPane, DemoBar, IssuePane, Photos, Price, Stars, TaskerRow } from "./parts";
import { type Mode, nextFor, useVisit, who } from "./visit";

export type VisitController = ReturnType<typeof createDialogController<string>>;

type Props = {
  controller: VisitController;
  today: string;
  userPhone: string | null;
  demo: AppConfig["demo"];
};

export function VisitDrawer(p: Props) {
  return (
    <Dialog controller={p.controller} presentation="auto">
      <DialogBackdrop className="vd-backdrop" />
      <DialogContent<string> className="vd" initialFocus="content">
        {(state) =>
          state.payload ? <Body key={state.payload} jobId={state.payload} {...p} /> : null
        }
      </DialogContent>
    </Dialog>
  );
}

const PAGE_TITLES = {
  pay: "Pay for this visit",
  cancel: "Cancel this booking?",
  issue: "Report a problem",
} as const;

function Close() {
  return (
    <DialogClose className="icon-btn vd-x" aria-label="Close">
      <XIcon />
    </DialogClose>
  );
}

function Body({ jobId, controller, today, userPhone, demo }: Props & { jobId: string }) {
  const router = useRouter();
  const { job, setJob, error, mode, setMode } = useVisit(jobId);
  const [scrolled, setScrolled] = useState(false);

  const done = (message: string, description?: string) => {
    toast.success(message, description ? { description } : undefined);
    controller.close();
    router.refresh();
  };
  const changed = (next: JobDetail) => {
    setJob(next);
    router.refresh();
  };

  if (error)
    return (
      <div className="vd-solo">
        <Close />
        <DialogTitle className="vd-title">Couldn't load this visit</DialogTitle>
        <p className="vp-muted">{error}</p>
      </div>
    );
  if (!job) return <Skeleton />;

  if (mode !== "view")
    return (
      <>
        <header className="vd-head vd-head-page">
          <button
            type="button"
            className="icon-btn"
            aria-label="Back"
            onClick={() => setMode("view")}
          >
            <ChevronLeft />
          </button>
          <DialogTitle className="vd-title">{PAGE_TITLES[mode]}</DialogTitle>
          <Close />
        </header>
        <div className="vd-page" key={mode}>
          <Page
            job={job}
            mode={mode}
            back={() => setMode("view")}
            done={done}
            userPhone={userPhone}
            demo={demo}
          />
        </div>
      </>
    );

  const date = localDate(job.scheduledStart);
  const near = Math.abs(daysBetween(today, date)) <= 1;
  const next = nextFor(job);
  const photos = [
    ...job.photos.filter((x) => x.kind !== "before"),
    ...job.photos.filter((x) => x.kind === "before"),
  ];
  const steps = progress(job);

  return (
    <>
      <header className="vd-head" data-scrolled={scrolled || undefined}>
        <div className="vd-head-tx">
          <DialogTitle className="vd-title">{job.category.name}</DialogTitle>
          <p className="vd-sub">
            {dayRel(date, today)}
            {near ? `, ${dayShort(date)}` : ""} · {timeRange(job)} · {job.site.name}
          </p>
          <div className="vd-meta">
            <StatusBadge job={job} />
            <span className="vp-ref">Ref {job.ref}</span>
          </div>
        </div>
        <Close />
      </header>

      <div className="vd-body" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}>
        <section className="vd-next" data-tone={next.tone} aria-live="polite">
          <p className="vd-next-t">{next.title}</p>
          <p className="vd-next-s">{next.text}</p>
          {"rate" in next && next.rate ? (
            <Stars job={job} onRated={() => done(`Thanks. ${who(job)} gets paid today.`)} />
          ) : null}
        </section>

        {demo ? <DemoBar job={job} onChange={changed} /> : null}

        {job.tasker ? (
          <section className="vd-sec">
            <h3>Tasker</h3>
            <TaskerRow job={job} />
          </section>
        ) : null}

        {photos.length ? (
          <section className="vd-sec">
            <h3>Photos</h3>
            <Photos photos={photos} />
          </section>
        ) : null}

        {job.status !== "cancelled" ? (
          <section className="vd-sec">
            <h3>Progress</h3>
            <ol className="vd-steps">
              {steps.map((s) => (
                <li key={s.title} data-state={s.state}>
                  <i aria-hidden="true" />
                  <span className="vd-step-t">{s.title}</span>
                  {s.sub ? <span className="vd-step-s">{s.sub}</span> : null}
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section className="vd-sec">
          <div className="vd-sec-h">
            <h3>Price</h3>
            <span>{ghs(job.total)}</span>
          </div>
          <Price job={job} />
          <p className="vp-muted">
            Fixed price from the Wokka rate card. Nothing extra on the day.
          </p>
        </section>
      </div>

      {"primary" in next || "secondary" in next ? (
        <footer className="vd-foot">
          {"secondary" in next && next.secondary ? (
            <button
              type="button"
              className="btn btn-ghost vd-btn"
              onClick={() => setMode(next.secondary.mode)}
            >
              {next.secondary.label}
            </button>
          ) : (
            <span />
          )}
          {"primary" in next && next.primary ? (
            <button
              type="button"
              className="btn btn-primary vd-btn"
              onClick={() => setMode(next.primary.mode)}
            >
              {next.primary.label}
            </button>
          ) : null}
        </footer>
      ) : null}
    </>
  );
}

function Page({
  job,
  mode,
  back,
  done,
  userPhone,
  demo,
}: {
  job: JobDetail;
  mode: Exclude<Mode, "view">;
  back: () => void;
  done: (m: string, d?: string) => void;
  userPhone: string | null;
  demo: AppConfig["demo"];
}) {
  if (mode === "pay" && job.total)
    return (
      <PayStep
        jobId={job.id}
        total={job.total}
        defaultPhone={userPhone}
        demo={demo}
        onPaid={() => done("Paid. Booking confirmed.", PAID_TEXT)}
      />
    );
  if (mode === "cancel")
    return <CancelPane job={job} onBack={back} onDone={() => done("Booking cancelled")} />;
  return (
    <IssuePane
      job={job}
      onBack={back}
      onDone={() =>
        done(
          "Problem reported",
          `We've held ${who(job)}'s pay. Wokka support will message you on WhatsApp within the hour.`,
        )
      }
    />
  );
}

function Skeleton() {
  return (
    <div className="vd-solo" aria-busy="true">
      <DialogTitle className="sr-only">Loading visit</DialogTitle>
      <span className="sk" style={{ width: 180, height: 20 }} />
      <span className="sk" style={{ width: 240, height: 14 }} />
      <span className="sk" style={{ width: 140, height: 22, borderRadius: 999 }} />
      <span className="sk" style={{ width: "100%", height: 96, borderRadius: 12, marginTop: 12 }} />
      <span className="sk" style={{ width: "80%", height: 14 }} />
      <span className="sk" style={{ width: "70%", height: 14 }} />
    </div>
  );
}
