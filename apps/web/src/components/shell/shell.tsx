"use client";

import {
  createPopoverController,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import type { AppConfig, BusinessSummary, Site } from "@wokka/contracts";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { loadSampleBusiness, logOut } from "@/lib/actions";
import { formatPhone } from "@/lib/format";
import { BookingPanel, type BookingPayload } from "../board/booking-panel";
import { JobPanel } from "../board/job-panel";
import { Avatar, CheckIcon, ChevronDown, PlusIcon, Spinner } from "../ui";

type JobController = ReturnType<typeof createPopoverController<string>>;
type BookController = ReturnType<typeof createPopoverController<BookingPayload>>;

export type ShellUser = { fullName: string | null; phone: string | null; photoUrl: string | null };

type ShellValue = {
  business: BusinessSummary;
  sites: Site[];
  today: string;
  user: ShellUser;
  demo: AppConfig["demo"];
  jobPop: JobController;
  bookPop: BookController;
};

const ShellContext = createContext<ShellValue | null>(null);

/** Shared state for every business page: who's here, their sites, and the two popovers. */
export function useShell() {
  const v = useContext(ShellContext);
  if (!v) throw new Error("useShell must be used inside <Shell>");
  return v;
}

const TABS = [
  { href: "", label: "Overview" },
  { href: "/bookings", label: "Bookings" },
  { href: "/schedules", label: "Schedules" },
  { href: "/sites", label: "Sites" },
  { href: "/team", label: "Team" },
  { href: "/invoices", label: "Invoices" },
] as const;

export function Shell({
  business,
  businesses,
  sites,
  today,
  user,
  demo,
  children,
}: Omit<ShellValue, "jobPop" | "bookPop"> & {
  businesses: BusinessSummary[];
  children: React.ReactNode;
}) {
  const [jobPop] = useState(() => createPopoverController<string>());
  const [bookPop] = useState(() => createPopoverController<BookingPayload>());
  const pathname = usePathname();
  const base = `/b/${business.id}`;
  const active =
    TABS.findLast((t) => pathname === base + t.href || pathname.startsWith(`${base}${t.href}/`))
      ?.href ?? "";

  return (
    <ShellContext.Provider value={{ business, sites, today, user, demo, jobPop, bookPop }}>
      <header className="shell-nav">
        <Link href={base} className="wordmark" aria-label="Wokka, overview">
          Wokka
        </Link>
        <BusinessSwitcher business={business} businesses={businesses} sites={sites.length} />
        <nav className="shell-tabs" aria-label="Business">
          {TABS.map((t) => (
            <Link
              key={t.label}
              href={base + t.href}
              aria-current={active === t.href ? "page" : undefined}
              prefetch
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="shell-right">
          <PopoverTrigger
            controller={bookPop}
            payload={{}}
            className="btn btn-primary"
            aria-label="Book a visit"
          >
            <PlusIcon />
            <span className="book-label">Book a visit</span>
          </PopoverTrigger>
          <Popover presentation="auto">
            <PopoverTrigger className="me-trigger" aria-label="Your account">
              <Avatar name={user.fullName} photoUrl={user.photoUrl} />
            </PopoverTrigger>
            <PopoverContent
              className="pop me-pop"
              side="bottom"
              align="end"
              sideOffset={8}
              collisionPadding={12}
            >
              <div className="pop-body" style={{ gap: 12 }}>
                <div>
                  <p className="font-extrabold">{user.fullName ?? "Your account"}</p>
                  <p className="text-xs text-ink-3">{formatPhone(user.phone)}</p>
                </div>
                <Link href="/onboarding?new=1" className="btn btn-ghost w-full">
                  Set up another business
                </Link>
                {demo ? <SampleBusinessButton /> : null}
                <form action={logOut}>
                  <button type="submit" className="btn btn-quiet w-full">
                    Log out
                  </button>
                </form>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {children}

      <Popover controller={jobPop} presentation="auto">
        <PopoverContent<string>
          className="pop"
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={16}
        >
          {(state) =>
            state.payload ? (
              <JobPanel
                key={state.payload}
                jobId={state.payload}
                today={today}
                userPhone={user.phone}
                demo={demo}
                close={() => jobPop.close()}
              />
            ) : null
          }
        </PopoverContent>
      </Popover>
      <Popover controller={bookPop} presentation="auto">
        <PopoverContent<BookingPayload>
          className="pop"
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={16}
        >
          {(state) =>
            state.payload ? (
              <BookingPanel
                key={`${state.payload.siteId ?? ""}|${state.payload.date ?? ""}`}
                payload={state.payload}
                sites={sites}
                businessId={business.id}
                today={today}
                userPhone={user.phone}
                demo={demo}
                close={() => bookPop.close()}
              />
            ) : null
          }
        </PopoverContent>
      </Popover>
    </ShellContext.Provider>
  );
}

function BusinessSwitcher({
  business,
  businesses,
  sites,
}: {
  business: BusinessSummary;
  businesses: BusinessSummary[];
  sites: number;
}) {
  const label = (
    <>
      <b>{business.name}</b>
      <span>
        {sites} site{sites === 1 ? "" : "s"}
      </span>
    </>
  );
  if (businesses.length < 2) return <div className="shell-biz">{label}</div>;
  return (
    <Popover presentation="auto">
      <PopoverTrigger
        className="shell-biz switcher"
        aria-label={`Switch business, now ${business.name}`}
      >
        <span className="flex min-w-0 flex-col">{label}</span>
        <ChevronDown size={14} />
      </PopoverTrigger>
      <PopoverContent
        className="pop me-pop"
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={12}
      >
        <div className="pop-body" style={{ gap: 4, padding: 8 }}>
          {businesses.map((b) => (
            <Link
              key={b.id}
              href={`/b/${b.id}`}
              className="menu-item"
              aria-current={b.id === business.id ? "true" : undefined}
            >
              <span className="truncate">{b.name}</span>
              {b.id === business.id ? <CheckIcon size={15} /> : null}
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Demo mode only: adds a business full of sample sites and visits, then opens it. */
function SampleBusinessButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost w-full"
        disabled={pending}
        data-pending={pending || undefined}
        onClick={async () => {
          setPending(true);
          const res = await loadSampleBusiness();
          setPending(false);
          if (res.ok) router.push(`/b/${res.data.businessId}`);
          else setError(res.message);
        }}
      >
        {pending ? <Spinner dark /> : null}
        Load a sample business
      </button>
      {error ? <p className="field-error">{error}</p> : null}
    </>
  );
}
