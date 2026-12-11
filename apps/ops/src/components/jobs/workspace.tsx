"use client";
import type { OpsJobDetail, OpsJobListItem } from "@wokka/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { call } from "@/lib/client";
import { dayKey, dayLabel, dayLong, ghs, isToday, time } from "@/lib/format";
import { useMedia } from "@/lib/use-media";
import { Icon } from "../icons";
import { roleLabel, useShell } from "../shell";
import { useToast } from "../toast";
import { Flags, Simulated, StatusBadge } from "../ui";
import { type Dialog, JobDialogs } from "./dialogs";
import { Panel, type PanelAction } from "./panel";

const FILTERS = {
  all: ["All", () => true],
  attention: [
    "Needs a person",
    (j: OpsJobListItem) =>
      j.flags.length > 0 || ["paid", "completed", "disputed"].includes(j.status),
  ],
  today: ["Today", (j: OpsJobListItem) => isToday(j.scheduledStart)],
  unassigned: ["Needs tasker", (j: OpsJobListItem) => j.status === "paid"],
  disputed: ["Disputed", (j: OpsJobListItem) => j.status === "disputed"],
  done: ["Done", (j: OpsJobListItem) => ["confirmed", "paid_out"].includes(j.status)],
} as const satisfies Record<string, readonly [string, (j: OpsJobListItem) => boolean]>;
type FilterKey = keyof typeof FILTERS;

const customerName = (j: OpsJobListItem) => j.customer.business?.name ?? j.customer.name ?? "";
const matches = (j: OpsJobListItem, q: string) => {
  const t = q.trim().toLowerCase().replace(/^wk-?/, "");
  if (!t) return true;
  return [
    j.ref.toLowerCase().replace(/^wk-?/, ""),
    j.site.name,
    customerName(j),
    j.tasker?.name,
    j.zone.name,
  ].some((v) => v?.toLowerCase().includes(t));
};

export function JobsWorkspace(props: {
  initial: OpsJobListItem[];
  total: number;
  initialJob: string | null;
  initialQ?: string;
}) {
  const { me, controls } = useShell();
  const toast = useToast();
  const tablet = useMedia("(max-width: 1179px)");
  const smallTablet = useMedia("(max-width: 1023px)");

  const [jobs, setJobs] = useState(props.initial);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [q, setQ] = useState(props.initialQ ?? "");
  const [pinned, setPinned] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(
    props.initialJob ??
      props.initial.find((j) => isToday(j.scheduledStart))?.id ??
      props.initial[0]?.id ??
      null,
  );
  const [open, setOpen] = useState(true);
  const [entering, setEntering] = useState(false);
  const [details, setDetails] = useState<Record<string, OpsJobDetail>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Tablets start with the drawer closed (unless a job was linked); desktops keep it docked.
  const firstTablet = useRef(true);
  useEffect(() => {
    if (tablet && firstTablet.current) {
      firstTablet.current = false;
      if (!props.initialJob) setOpen(false);
    }
    if (!tablet) setOpen(true);
  }, [tablet, props.initialJob]);
  // Bring the linked or default job's row into view once, on arrival.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on mount
  useEffect(() => {
    if (selected)
      document.querySelector(`tr.row[data-id="${selected}"]`)?.scrollIntoView({ block: "center" });
  }, []);
  useEffect(() => {
    if (!entering) return;
    const id = requestAnimationFrame(() => setEntering(false));
    return () => cancelAnimationFrame(id);
  }, [entering]);

  const list = useMemo(
    () =>
      jobs
        .filter((j) => j.id === pinned || (FILTERS[filter][1](j) && matches(j, q)))
        .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart)),
    [jobs, filter, q, pinned],
  );
  const index = list.findIndex((j) => j.id === selected);
  const job = jobs.find((j) => j.id === selected) ?? null;

  const load = useCallback(
    async (id: string, force = false) => {
      if (!force && details[id]) return;
      try {
        const d = await call("opsJob", { params: { jobId: id } });
        setDetails((m) => ({ ...m, [id]: d }));
        setErrors(({ [id]: _, ...rest }) => rest);
      } catch (e) {
        setErrors((m) => ({
          ...m,
          [id]: e instanceof Error ? e.message : "Couldn't load this job.",
        }));
      }
    },
    [details],
  );

  useEffect(() => {
    if (selected && open) load(selected);
    if (selected) window.history.replaceState(null, "", `/jobs?job=${selected}`);
  }, [selected, open, load]);

  const openPanel = () => {
    if (!open) {
      setOpen(true);
      if (tablet) setEntering(true);
    }
  };
  const select = (id: string, reveal = true) => {
    setSelected(id);
    setMenu(null);
    if (reveal) openPanel();
  };
  const step = (dir: 1 | -1) => {
    const next = list[Math.max(0, Math.min(list.length - 1, index + dir))];
    if (!next || next.id === selected) return;
    select(next.id, false);
    requestAnimationFrame(() =>
      document.querySelector(`tr.row[data-id="${next.id}"]`)?.scrollIntoView({ block: "nearest" }),
    );
  };

  const onAction = (a: PanelAction) => {
    const d = selected ? details[selected] : null;
    if (!d || !selected) return;
    const c = d.can[a];
    if (!c?.allowed) return toast(c?.reason ?? "Not available right now.", { tone: "bad" });
    setMenu(null);
    setDialog({ kind: a, jobId: selected });
  };

  /** A dialog finished: take the updated detail, refresh the row, keep it visible. */
  const onDone = (d: OpsJobDetail, message: string) => {
    setDetails((m) => ({ ...m, [d.header.id]: d }));
    setJobs((js) =>
      js.map((j) =>
        j.id === d.header.id
          ? {
              ...j,
              status: d.header.status,
              flags: d.header.flags,
              total: d.header.money.price,
              tasker: d.header.tasker
                ? { id: d.header.tasker.id, name: d.header.tasker.name }
                : null,
            }
          : j,
      ),
    );
    setPinned(d.header.id);
    setDialog(null);
    toast(message, { simulated: d.header.simulated });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if (e.key === "Escape") {
        if (menu) setMenu(null);
        else if (dialog) setDialog(null);
        else if (typing) (e.target as HTMLElement).blur();
        else if (open) setOpen(false);
        return;
      }
      if (
        typing ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        dialog ||
        menu ||
        document.querySelector(".v3-palette")
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        step(1);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        step(-1);
      } else if (e.key === "Enter" && selected) openPanel();
      else if (e.key === "a" && selected) {
        const c = selected ? details[selected]?.can : null;
        onAction(c?.assign?.allowed ? "assign" : "reassign");
      } else if (e.key === "n" && selected) onAction("note");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const switchesOn = (controls?.items ?? []).filter(
    (c) => c.value === true || (Array.isArray(c.value) && c.value.length > 0),
  );
  const showCustomer = !smallTablet;
  const cols = showCustomer ? 6 : 5;

  let lastDay = "";
  const rows: React.ReactNode[] = [];
  for (const j of list) {
    const k = dayKey(j.scheduledStart);
    if (k !== lastDay) {
      lastDay = k;
      const n = list.filter((x) => dayKey(x.scheduledStart) === k).length;
      const rel = dayLabel(j.scheduledStart);
      const long = dayLong(j.scheduledStart);
      rows.push(
        <tr className="day" key={`d${k}`}>
          <td colSpan={cols}>
            {rel === long ? long : `${rel} · ${long}`}
            <span>
              {n} job{n === 1 ? "" : "s"}
            </span>
          </td>
        </tr>,
      );
    }
    rows.push(
      <tr
        key={j.id}
        className="row"
        data-id={j.id}
        aria-selected={j.id === selected}
        onClick={() => select(j.id)}
      >
        <td className="ref">{j.ref}</td>
        <td className="time">{time(j.scheduledStart)}</td>
        <td className="site" title={`${j.site.name} · ${j.category.name}`}>
          {j.site.name}
          <small>{j.category.name}</small>
        </td>
        {showCustomer && <td title={customerName(j)}>{customerName(j)}</td>}
        <td className="r">{ghs(j.total)}</td>
        <td>
          <span className="stat">
            <StatusBadge status={j.status} />
            <Flags flags={j.flags} short />
          </span>
        </td>
      </tr>,
    );
  }

  const d = selected ? (details[selected] ?? null) : null;
  const docked = open && job && !tablet;

  return (
    <>
      <div className="lg-bar">
        <h1>
          Jobs <span className="n">{list.length}</span>
        </h1>
        <fieldset className="lg-chips">
          <legend className="sr">Filter</legend>
          {(Object.keys(FILTERS) as FilterKey[]).map((k) => (
            <button
              type="button"
              key={k}
              className="chip"
              aria-pressed={filter === k}
              onClick={() => {
                setFilter(k);
                setPinned(null);
              }}
            >
              {FILTERS[k][0]}
            </button>
          ))}
        </fieldset>
        <label className="search">
          <Icon name="search" />
          <input
            ref={searchRef}
            placeholder="Filter by code, site or name"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPinned(null);
            }}
            aria-label="Filter jobs"
          />
          <span className="kbd">/</span>
        </label>
        <span className="meta">
          {me.demoMode && <Simulated />}
          {switchesOn.length ? (
            <span className="warn-text">{switchesOn.length} switch on</span>
          ) : (
            "Dispatch on"
          )}
        </span>
      </div>
      <div className={`lg2 ${docked ? "docked" : ""}`}>
        <div className="lg2-list">
          <table className="lg-table" aria-label="Jobs">
            <colgroup>
              <col className="c-job" />
              <col className="c-when" />
              <col className="c-site" />
              {showCustomer && <col className="c-cust" />}
              <col className="c-total" />
              <col className="c-status" />
            </colgroup>
            <thead>
              <tr>
                <th>Job</th>
                <th>Time</th>
                <th>Site</th>
                {showCustomer && <th>Customer</th>}
                <th className="r">Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows
              ) : (
                <tr>
                  <td colSpan={cols} className="empty">
                    <b>No jobs match</b>Try another filter or clear the search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {props.total > jobs.length && (
            <p className="list-note">
              Showing the {jobs.length} most recent of {props.total} jobs. Search by code to find
              older ones.
            </p>
          )}
        </div>
        {open && job && (
          <Panel
            job={job}
            detail={d}
            error={selected ? (errors[selected] ?? null) : null}
            canPrev={index > 0}
            canNext={index >= 0 && index < list.length - 1}
            drawer={tablet}
            entering={entering}
            menuOpen={!!menu}
            onStep={step}
            onClose={() => setOpen(false)}
            onAction={onAction}
            onMenu={(el) => {
              const r = el.getBoundingClientRect();
              setMenu((m) =>
                m
                  ? null
                  : {
                      top: Math.round(r.bottom + 6),
                      right: Math.round(window.innerWidth - r.right),
                    },
              );
            }}
          />
        )}
      </div>
      <footer className="lg-foot">
        <span className="k">
          <span className="kbd">J</span>
          <span className="kbd">K</span>Move
        </span>
        <span className="k">
          <span className="kbd">↵</span>Open
        </span>
        <span className="k">
          <span className="kbd">A</span>Assign
        </span>
        <span className="k">
          <span className="kbd">N</span>Note
        </span>
        <span className="k">
          <span className="kbd">/</span>Filter
        </span>
        <span className="k">
          <span className="kbd">⌘K</span>Search
        </span>
        <span className="who">
          {me.user.name ?? "Staff"} · {roleLabel(me.role)}
        </span>
      </footer>
      {menu && d && (
        <>
          <button
            type="button"
            className="scrim clear"
            aria-label="Close menu"
            onClick={() => setMenu(null)}
          />
          <div className="menu" role="menu" style={{ top: menu.top, right: menu.right }}>
            {(
              [
                ["standby", "Send to standby", "Swap in a standby tasker and log a no-show"],
                ["adjust_price", "Adjust price", "Change the total, with a reason"],
                ["cancel", "Cancel job", "Refunds anything the customer paid"],
              ] as const
            ).map(([key, label, desc]) => {
              const c = d.can[key] ?? { allowed: false, reason: "Not available." };
              return (
                <button
                  type="button"
                  role="menuitem"
                  key={key}
                  className={key === "cancel" ? "danger" : ""}
                  aria-disabled={!c.allowed}
                  onClick={() => onAction(key)}
                >
                  {label}
                  <small>{c.allowed ? desc : c.reason}</small>
                </button>
              );
            })}
          </div>
        </>
      )}
      {dialog && d && (
        <JobDialogs dialog={dialog} detail={d} onClose={() => setDialog(null)} onDone={onDone} />
      )}
    </>
  );
}
