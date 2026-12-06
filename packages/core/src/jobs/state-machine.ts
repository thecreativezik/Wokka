import type { JobStatus } from "@wokka/contracts";
import { DomainError } from "../errors";

/**
 * Allowed job status changes. The database enforces the same table in
 * app.job_transition_allowed (supabase/migrations/*_jobs.sql); a test keeps them identical.
 */
export const JOB_TRANSITIONS: Readonly<Record<JobStatus, readonly JobStatus[]>> = {
  requested: ["quoted", "cancelled"],
  quoted: ["quoted", "paid", "cancelled"],
  paid: ["assigned", "cancelled"],
  // assigned -> paid: the tasker dropped out and the job goes back to dispatch.
  assigned: ["in_progress", "paid", "cancelled"],
  in_progress: ["completed", "disputed"],
  completed: ["confirmed", "disputed"],
  confirmed: ["paid_out"],
  disputed: ["confirmed", "cancelled"],
  paid_out: [],
  cancelled: [],
};

/** A job can start life in these states (quoted when booked through a priced form). */
export const INITIAL_JOB_STATUSES: readonly JobStatus[] = ["requested", "quoted"];

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return JOB_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: JobStatus, to: JobStatus): void {
  if (!canTransition(from, to)) {
    throw new DomainError("invalid_transition", `A ${from} job can't become ${to}.`, { from, to });
  }
}

export function isTerminal(status: JobStatus): boolean {
  return JOB_TRANSITIONS[status].length === 0;
}

/** Customers may cancel themselves only before work starts; later it's a dispute for ops. */
export function customerCanCancel(status: JobStatus): boolean {
  return (
    status === "requested" || status === "quoted" || status === "paid" || status === "assigned"
  );
}
