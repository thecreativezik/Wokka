import type { JobDetail, JobStatus, JobSummary } from "@wokka/contracts";
import { firstName, localTime } from "./format";

export type Tone = "gray" | "amber" | "indigo" | "blue" | "live" | "green" | "red";

/** Customer-facing labels for the ten job statuses. */
export const STATUS: Record<JobStatus, { label: string; tone: Tone }> = {
  requested: { label: "Requested", tone: "gray" },
  quoted: { label: "Waiting for payment", tone: "amber" },
  paid: { label: "Paid, finding a tasker", tone: "indigo" },
  assigned: { label: "Tasker assigned", tone: "blue" },
  in_progress: { label: "In progress", tone: "live" },
  completed: { label: "Needs your OK", tone: "amber" },
  confirmed: { label: "Done", tone: "green" },
  paid_out: { label: "Done", tone: "green" },
  disputed: { label: "Under review", tone: "red" },
  cancelled: { label: "Cancelled", tone: "gray" },
};

export const NEEDS_YOU: JobStatus[] = ["quoted", "completed"];
export const ACTIVE: JobStatus[] = [
  "quoted",
  "paid",
  "assigned",
  "in_progress",
  "completed",
  "disputed",
];
export const CANCELLABLE: JobStatus[] = ["quoted", "paid", "assigned"];

export const isLaundry = (j: Pick<JobSummary, "category">) => j.category.code.startsWith("laundry");
/** "09:00–12:00" or "Pickup 14:00" */
export const timeRange = (j: Pick<JobSummary, "scheduledStart" | "scheduledEnd" | "category">) =>
  isLaundry(j) || !j.scheduledEnd
    ? `${isLaundry(j) ? "Pickup " : ""}${localTime(j.scheduledStart)}`
    : `${localTime(j.scheduledStart)}–${localTime(j.scheduledEnd)}`;

export type Step = { title: string; sub?: string; state: "done" | "now" | "todo" };

/** The visit's progress, from its status history. */
export function progress(job: JobDetail): Step[] {
  const at = (s: JobStatus) => job.events.find((e) => e.toStatus === s)?.at;
  const t = (iso?: string | null) => (iso ? localTime(iso) : undefined);
  const name = firstName(job.tasker?.name);
  const noShow = job.incidents.find((i) => i.kind === "no_show");
  const order: JobStatus[] = [
    "quoted",
    "paid",
    "assigned",
    "in_progress",
    "completed",
    "confirmed",
  ];
  const reached = (s: JobStatus) =>
    order.indexOf(
      job.status === "paid_out"
        ? "confirmed"
        : job.status === "disputed"
          ? "completed"
          : job.status,
    ) >= order.indexOf(s);

  const steps: Step[] = [
    { title: "Booked", sub: t(at("quoted") ?? job.events[0]?.at), state: "done" },
    {
      title: job.status === "quoted" ? "Waiting for payment" : "Paid",
      sub: job.status === "quoted" ? "A tasker is assigned once it's paid" : t(at("paid")),
      state: reached("paid") ? "done" : "now",
    },
    {
      title: name ? `${name} accepted` : "A vetted tasker accepts",
      sub:
        job.status === "paid"
          ? "Finding someone in your zone now"
          : (noShow?.outcome ?? t(at("assigned"))),
      state: reached("assigned") ? "done" : job.status === "paid" ? "now" : "todo",
    },
    {
      title: "Checked in with a selfie",
      sub: t(job.arrivedAt),
      state: job.arrivedAt || reached("in_progress") ? "done" : "todo",
    },
    {
      title: "Finished, with after photos",
      sub: job.status === "in_progress" ? "Working now" : t(at("completed")),
      state: reached("completed") ? "done" : job.status === "in_progress" ? "now" : "todo",
    },
    {
      title: job.status === "disputed" ? "Under review" : "You confirmed",
      sub:
        job.status === "completed"
          ? "Waiting for you"
          : job.rating
            ? `Rated ${job.rating.score} of 5`
            : t(at("confirmed")),
      state: reached("confirmed")
        ? "done"
        : job.status === "completed" || job.status === "disputed"
          ? "now"
          : "todo",
    },
  ];
  return steps;
}
