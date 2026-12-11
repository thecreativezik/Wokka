"use client";

/**
 * One visit: loading it, the one thing to know and do about it now, and its actions (pay, cancel,
 * rate, report, and the demo-only steps that stand in for the tasker).
 */

import type { DemoJobAction, JobDetail } from "@wokka/contracts";
import { useCallback, useEffect, useState } from "react";
import {
  cancelBooking,
  confirmAndRate,
  loadJob,
  reportProblem,
  runDemoAction,
} from "@/lib/actions";
import { firstName, ghs, inTime, localTime } from "@/lib/format";

export type Mode = "view" | "pay" | "cancel" | "issue";

/** Loads one visit and keeps it fresh after demo steps. */
export function useVisit(jobId: string | null) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  useEffect(() => {
    if (!jobId) return;
    let live = true;
    setJob(null);
    setError(null);
    setMode("view");
    loadJob(jobId).then((r) => {
      if (!live) return;
      if (r.ok) setJob(r.data);
      else setError(r.message);
    });
    return () => {
      live = false;
    };
  }, [jobId]);
  return { job, setJob, error, mode, setMode };
}

export const who = (job: JobDetail) => firstName(job.tasker?.name) || "Your tasker";

/** The one thing to know, and do, about this visit right now. */
export function nextFor(job: JobDetail) {
  const name = who(job);
  switch (job.status) {
    case "quoted":
      return {
        tone: "warn" as const,
        title: "Pay to confirm this booking",
        text: "A vetted tasker is assigned as soon as it's paid.",
        primary: { label: `Pay ${ghs(job.total)}`, mode: "pay" as Mode },
        secondary: { label: "Cancel booking", mode: "cancel" as Mode },
      };
    case "paid":
      return {
        tone: "info" as const,
        title: "Finding a vetted tasker",
        text: "We're matching someone in your zone, usually within minutes.",
        secondary: { label: "Cancel booking", mode: "cancel" as Mode },
      };
    case "assigned":
      return {
        tone: "info" as const,
        title: `${name} is booked`,
        text: `${name} confirms the evening before, and again when leaving.`,
        secondary: { label: "Cancel booking", mode: "cancel" as Mode },
      };
    case "in_progress":
      return {
        tone: "live" as const,
        title: `${name} is working now`,
        text: job.arrivedAt
          ? `Checked in with a selfie at ${localTime(job.arrivedAt)}.`
          : "Checked in on arrival.",
        secondary: { label: "Report a problem", mode: "issue" as Mode },
      };
    case "completed":
      return {
        tone: "warn" as const,
        title: `How did ${name} do?`,
        text: `Your rating confirms the visit and releases ${name}'s pay.${job.autoConfirmAt ? ` It confirms itself ${inTime(job.autoConfirmAt)}.` : ""}`,
        rate: true,
        secondary: { label: "Report a problem", mode: "issue" as Mode },
      };
    case "disputed": {
      const open = job.incidents.find((i) => i.kind !== "no_show" && i.status !== "resolved");
      return {
        tone: "bad" as const,
        title: "Under review",
        text: `${name}'s pay is on hold while Wokka support looks into it.${open ? ` ${open.description}` : ""}`,
      };
    }
    case "confirmed":
    case "paid_out":
      return {
        tone: "ok" as const,
        title: "Done",
        text: job.rating
          ? `You rated it ${job.rating.score} of 5.`
          : "Confirmed. Thanks for booking with Wokka.",
      };
    case "cancelled":
      return { tone: "muted" as const, title: "Cancelled", text: "This booking was cancelled." };
    default:
      return { tone: "muted" as const, title: "Requested", text: "We're pricing this visit." };
  }
}

export async function rate(job: JobDetail, n: number) {
  return confirmAndRate(job.id, n);
}

export const CANCEL_REASONS = [
  "Plans changed",
  "Booked by mistake",
  "Found someone else",
  "Other",
] as const;
export async function cancel(job: JobDetail, reason: string) {
  const r = await cancelBooking(job.id, reason);
  if (r.ok) return null;
  return r.code === "cancel_needs_refund"
    ? `${r.message} Message Wokka support on WhatsApp and we'll cancel and refund it for you.`
    : r.message;
}

export const ISSUE_KINDS = [
  { value: "quality", label: "Not done well" },
  { value: "damage", label: "Damage" },
  { value: "theft", label: "Missing item" },
  { value: "other", label: "Other" },
] as const;
export type IssueKind = (typeof ISSUE_KINDS)[number]["value"];
export async function report(job: JobDetail, kind: IssueKind, text: string) {
  if (text.trim().length < 10) return "Tell us a little more about what went wrong.";
  const r = await reportProblem(job.id, kind, text.trim());
  return r.ok ? null : (r.fields?.description ?? r.message);
}

export const DEMO_STEPS: Partial<
  Record<JobDetail["status"], { action: DemoJobAction; label: string }[]>
> = {
  paid: [{ action: "assign", label: "Assign a tasker" }],
  assigned: [
    { action: "check_in", label: "Tasker checks in" },
    { action: "no_show", label: "Simulate a no-show" },
  ],
  in_progress: [{ action: "complete", label: "Tasker finishes" }],
  completed: [{ action: "auto_confirm", label: "Let it confirm itself" }],
};
export function useDemo(job: JobDetail | null, onChange: (j: JobDetail) => void) {
  const [pending, setPending] = useState<DemoJobAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (action: DemoJobAction) => {
      if (!job) return;
      setPending(action);
      setError(null);
      const r = await runDemoAction(job.id, action);
      setPending(null);
      if (r.ok) onChange(r.data);
      else setError(r.message);
    },
    [job, onChange],
  );
  return { steps: job ? (DEMO_STEPS[job.status] ?? []) : [], pending, error, run };
}

export const photoLabel = (k: string) =>
  k === "before" ? "Before" : k === "after" ? "After" : "Problem";
