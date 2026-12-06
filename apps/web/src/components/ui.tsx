import type { JobSummary } from "@wokka/contracts";
import type { SVGProps } from "react";
import { initials } from "@/lib/format";
import { STATUS } from "@/lib/jobs";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };
const base = ({ size = 16, ...p }: IconProps) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  ...p,
});

export const PlusIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const CheckIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
export const XIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const ChevronDown = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);
export const ChevronLeft = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="m15 6-6 6 6 6" />
  </svg>
);
export const ChevronRight = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);
export const MinusIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="M5 12h14" />
  </svg>
);
export const AlertIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5h.01" />
  </svg>
);
export const WifiOffIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 15.8a4.8 4.8 0 0 1 6.4 0M12 19.5h.01M3 3l18 18" />
  </svg>
);
export const StarIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base({ ...p, stroke: "none" })} fill="currentColor">
    <path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8Z" />
  </svg>
);

const avIndex = (name: string) => [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 5;
export const UserIcon = (p: IconProps) => (
  <svg aria-hidden="true" {...base(p)}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 19.5a7 7 0 0 1 14 0" />
  </svg>
);

export function Avatar({
  name,
  photoUrl,
  size,
}: {
  name: string | null | undefined;
  photoUrl?: string | null;
  size?: "lg";
}) {
  const n = name ?? "?";
  return (
    <span className={`av av-${avIndex(n)} ${size ?? ""}`} aria-hidden="true">
      {/* biome-ignore lint/performance/noImgElement: signed URLs from the API, not static assets */}
      {photoUrl ? <img src={photoUrl} alt="" /> : name ? initials(n) : <UserIcon size={16} />}
    </span>
  );
}

export function StatusBadge({ job, label }: { job: Pick<JobSummary, "status">; label?: string }) {
  const m = STATUS[job.status];
  const dot = job.status === "in_progress" || job.status === "paid";
  return (
    <span className={`badge t-${m.tone}`}>
      {dot ? <span className="dot" /> : null}
      {label ?? m.label}
    </span>
  );
}

export function Spinner({ dark }: { dark?: boolean }) {
  return <span className={`spin ${dark ? "dark" : ""}`} aria-hidden="true" />;
}
