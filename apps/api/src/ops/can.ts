import { type Can, can, type JobStatus, type OpsJobAction, type StaffRole } from "@wokka/contracts";

/** "+233532746604" -> "+233 •• ••• 6604" unless the role may see personal data. */
export function maskPhone(phone: string | null, role: StaffRole): string | null {
  if (!phone) return null;
  if (can(role, "pii.view")) return phone;
  const m = phone.match(/^(\+\d{3})\d*(\d{4})$/);
  return m ? `${m[1]} •• ••• ${m[2]}` : "•••";
}

const OPEN: JobStatus[] = ["requested", "quoted", "paid", "assigned"];

/**
 * What a staff member may do to a job right now. One place for role and status rules so the
 * console never re-implements them: a disabled button shows `reason`.
 */
export function jobCan(
  role: StaffRole,
  job: { status: JobStatus; hasTasker: boolean; paidPesewas: number; refundedPesewas: number },
  switches: { dispatchPaused: boolean },
): Can {
  const allow = (ok: boolean, reason: string) =>
    ok ? { allowed: true } : { allowed: false, reason };
  const roleCan = (cap: Parameters<typeof can>[1], action: string) =>
    can(role, cap) ? null : { allowed: false, reason: `Your role (${role}) can't ${action}.` };
  const s = job.status;
  const dispatchReason =
    s === "requested" || s === "quoted"
      ? "Not paid yet."
      : s === "assigned"
        ? "Already assigned."
        : `The job is ${s.replace("_", " ")}.`;

  const result: Record<OpsJobAction, { allowed: boolean; reason?: string }> = {
    assign:
      roleCan("dispatch", "assign taskers") ??
      (switches.dispatchPaused
        ? allow(false, "Dispatch is paused.")
        : allow(s === "paid" && !job.hasTasker, dispatchReason)),
    reassign:
      roleCan("dispatch", "reassign taskers") ??
      (switches.dispatchPaused
        ? allow(false, "Dispatch is paused.")
        : allow(s === "assigned", "Only an assigned job can be reassigned.")),
    standby:
      roleCan("dispatch", "send jobs to standby") ??
      (switches.dispatchPaused
        ? allow(false, "Dispatch is paused.")
        : allow(s === "assigned", "Only an assigned job can go to standby.")),
    cancel:
      roleCan("dispatch", "cancel jobs") ??
      allow(OPEN.includes(s), "Work has started; settle it as an incident instead."),
    refund:
      roleCan("money.refund", "refund") ??
      (job.paidPesewas === 0
        ? allow(false, "Not paid yet.")
        : allow(job.refundedPesewas < job.paidPesewas, "Already fully refunded.")),
    adjust_price:
      roleCan("price.adjust", "adjust prices") ??
      allow(s === "requested" || s === "quoted", "Paid already: use a refund instead."),
    confirm:
      roleCan("incidents.decide", "confirm jobs") ??
      allow(s === "completed", "Only a completed job can be confirmed."),
    dispute:
      roleCan("incidents.decide", "dispute jobs") ??
      allow(
        s === "in_progress" || s === "completed",
        "Only work underway or just finished can be disputed.",
      ),
    note:
      role === "read_only"
        ? { allowed: false, reason: "Read-only staff can't add notes." }
        : { allowed: true },
  };
  return result;
}
