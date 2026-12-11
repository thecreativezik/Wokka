"use client";
import type { ListControlsResponse, OpsCounts, OpsMe } from "@wokka/contracts";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { logout } from "@/app/login/actions";
import { call } from "@/lib/client";
import { Icon, MoreIcon } from "./icons";
import { Palette } from "./palette";

type ShellCtx = {
  me: OpsMe;
  counts: OpsCounts | null;
  controls: ListControlsResponse | null;
  openPalette: () => void;
};
const Ctx = createContext<ShellCtx | null>(null);
export const useShell = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useShell outside Shell");
  return c;
};

export const NAV: {
  href: string;
  label: string;
  /** Folds into More on tablets. */
  secondary?: boolean;
  badge?: (c: OpsCounts) => [number | null, "red" | ""];
}[] = [
  { href: "/overview", label: "Overview" },
  { href: "/jobs", label: "Jobs", badge: (c) => [c.noShowRisk || null, "red"] },
  { href: "/conversations", label: "Conversations", badge: (c) => [c.handoversWaiting, ""] },
  { href: "/incidents", label: "Incidents", badge: (c) => [c.openIncidents || null, "red"] },
  { href: "/taskers", label: "Taskers", badge: (c) => [c.pendingApplicants || null, ""] },
  { href: "/customers", label: "Customers", secondary: true },
  {
    href: "/money",
    label: "Money",
    secondary: true,
    badge: (c) => [c.failedPayouts || null, "red"],
  },
  { href: "/reports", label: "Reports", secondary: true },
];
export const MORE = [
  { href: "/agent", label: "WhatsApp and agent" },
  { href: "/settings", label: "Pricing and settings" },
  { href: "/controls", label: "Controls" },
  { href: "/team", label: "Team and audit log" },
];

const ROLE: Record<OpsMe["role"], string> = {
  super_admin: "super admin",
  ops: "ops",
  finance: "finance",
  support: "support",
  read_only: "read only",
};
export const roleLabel = (r: OpsMe["role"]) => ROLE[r];

export function Shell(props: {
  me: OpsMe;
  counts: OpsCounts | null;
  controls: ListControlsResponse | null;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [counts, setCounts] = useState(props.counts);
  const [palette, setPalette] = useState(false);
  const [more, setMore] = useState(false);

  // Badges refresh every 15 s while the tab is visible.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") call("opsCounts").then(setCounts, () => {});
    };
    const id = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: close the More menu on navigation
  useEffect(() => setMore(false), [path]);

  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  const moreActive = MORE.some((m) => active(m.href));
  const secActive = NAV.some((n) => n.secondary && active(n.href));

  return (
    <Ctx.Provider
      value={{
        me: props.me,
        counts,
        controls: props.controls,
        openPalette: () => setPalette(true),
      }}
    >
      <div className="too-small">
        <span className="wordmark">Wokka</span>
        <h1>Open Ops on a bigger screen</h1>
        <p>
          The console is built for computers and tablets. Use a screen at least 768 pixels wide.
        </p>
      </div>
      <div className="lg">
        <header className="lg-top">
          <Link href="/overview" className="wordmark">
            Wokka
          </Link>
          <nav aria-label="Console">
            {NAV.map((n) => {
              const [count, tone] = counts && n.badge ? n.badge(counts) : [null, ""];
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`tab ${n.secondary ? "sec" : ""}`}
                  aria-current={active(n.href) ? "page" : undefined}
                >
                  {n.label}
                  {count ? <span className={`count ${tone}`}>{count}</span> : null}
                </Link>
              );
            })}
            <span className="nav-more">
              <button
                type="button"
                className="tab"
                aria-haspopup="menu"
                aria-expanded={more}
                aria-current={moreActive ? "page" : undefined}
                data-sec-active={secActive || undefined}
                onClick={() => setMore((m) => !m)}
              >
                More
                <Icon name="down" />
              </button>
            </span>
          </nav>
          <button
            type="button"
            className="lg-cmd"
            onClick={() => setPalette(true)}
            aria-label="Search or run a command"
          >
            <Icon name="search" />
            <span>Search or run a command</span>
            <span className="kbd">⌘K</span>
          </button>
          <form action={logout}>
            <button
              type="submit"
              className="icon-btn top-out"
              aria-label="Log out"
              title={`Log out ${props.me.user.name ?? ""}`}
            >
              <Icon name="logout" />
            </button>
          </form>
        </header>
        {more && (
          <>
            <button
              type="button"
              className="scrim clear"
              aria-label="Close menu"
              onClick={() => setMore(false)}
            />
            <div className="menu nav-menu" role="menu">
              {NAV.filter((n) => n.secondary).map((m) => (
                <Link
                  key={m.href}
                  href={m.href}
                  role="menuitem"
                  className="menu-sec"
                  aria-current={active(m.href) ? "page" : undefined}
                >
                  {m.label}
                </Link>
              ))}
              {MORE.map((m) => (
                <Link
                  key={m.href}
                  href={m.href}
                  role="menuitem"
                  aria-current={active(m.href) ? "page" : undefined}
                >
                  {m.label}
                </Link>
              ))}
            </div>
          </>
        )}
        {props.children}
      </div>
      {palette && <Palette onClose={() => setPalette(false)} />}
    </Ctx.Provider>
  );
}

export { MoreIcon };
