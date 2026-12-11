import type { JobFlag, JobStatus } from "@wokka/contracts";
import { initials, STATUS } from "@/lib/format";

export function StatusBadge({ status }: { status: JobStatus }) {
  const [label, tone] = STATUS[status] ?? [status, "gray"];
  return (
    <span className={`badge status t-${tone}`}>
      <span className="dot" />
      {label}
    </span>
  );
}

const FLAG_TEXT: Record<JobFlag, [long: string, short: string, amber: boolean]> = {
  no_show_risk: ["No-show risk", "No-show risk", false],
  open_incident: ["Open incident", "Incident", false],
  failed_payment: ["Payment failed", "Payment failed", true],
  price_adjusted: ["Price changed", "Price changed", true],
};

export function Flags({ flags, short = false }: { flags: JobFlag[]; short?: boolean }) {
  return (
    <>
      {flags.map((f) => (
        <span key={f} className={`flagdot ${FLAG_TEXT[f][2] ? "amber" : ""}`}>
          {short ? FLAG_TEXT[f][1] : FLAG_TEXT[f][0]}
        </span>
      ))}
    </>
  );
}

export function Simulated({ quiet = false }: { quiet?: boolean }) {
  return (
    <span
      className={quiet ? "ip-sim" : "badge t-sim"}
      title="Demo data: payments, photos and people are simulated"
    >
      Simulated
    </span>
  );
}

export function Avatar({
  name,
  url,
  className = "",
}: {
  name: string | null;
  url?: string | null;
  className?: string;
}) {
  return (
    <span className={`avatar ${className}`}>
      {/* biome-ignore lint/performance/noImgElement: tiny signed avatars; next/image adds nothing here */}
      {url ? <img src={url} alt="" /> : initials(name)}
    </span>
  );
}
