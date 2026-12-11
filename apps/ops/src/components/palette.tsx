"use client";
import type { OpsSearchResponse } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { call } from "@/lib/client";
import { when } from "@/lib/format";
import { Icon, type IconName } from "./icons";
import { MORE, NAV } from "./shell";
import { StatusBadge } from "./ui";

type Item = {
  key: string;
  group: string;
  label: string;
  meta?: React.ReactNode;
  icon: IconName;
  go: string;
};

/** ⌘K: jump to a job, person, business or page. No open/close animation: it's used constantly. */
export function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<OpsSearchResponse | null>(null);
  const [hot, setHot] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return setHits(null);
    const id = setTimeout(() => {
      call("opsSearch", { query: { q: term } }).then(setHits, () => setHits(null));
    }, 160);
    return () => clearTimeout(id);
  }, [q]);

  const items = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase();
    const out: Item[] = [];
    for (const j of hits?.jobs ?? [])
      out.push({
        key: `j${j.id}`,
        group: "Jobs",
        label: `${j.ref} · ${j.siteName}`,
        meta: (
          <>
            <StatusBadge status={j.status} />{" "}
            <span className="muted">{when(j.scheduledStart)}</span>
          </>
        ),
        icon: "jobs",
        go: `/jobs?job=${j.id}`,
      });
    for (const p of hits?.people ?? [])
      out.push({
        key: `p${p.userId}`,
        group: "People",
        label: p.name ?? p.phone ?? "Unnamed",
        meta: (
          <span className="muted">{[p.roles.join(", "), p.phone].filter(Boolean).join(" · ")}</span>
        ),
        icon: "user",
        go: p.roles.includes("tasker")
          ? `/taskers?q=${encodeURIComponent(p.name ?? "")}`
          : `/customers?q=${encodeURIComponent(p.name ?? "")}`,
      });
    for (const b of hits?.businesses ?? [])
      out.push({
        key: `b${b.id}`,
        group: "Businesses",
        label: b.name,
        icon: "store",
        go: `/customers?q=${encodeURIComponent(b.name)}`,
      });
    for (const n of [...NAV, ...MORE])
      if (!term || n.label.toLowerCase().includes(term))
        out.push({ key: n.href, group: "Go to", label: n.label, icon: "back", go: n.href });
    return out;
  }, [hits, q]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new result set starts at the top
  useEffect(() => setHot(0), [items.length]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow the highlighted row
  useEffect(() => {
    listRef.current?.querySelector("[data-hot]")?.scrollIntoView({ block: "nearest" });
  }, [hot]);

  const pick = (it: Item | undefined) => {
    if (!it) return;
    onClose();
    router.push(it.go);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHot((h) => Math.min(items.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHot((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(items[hot]);
    }
  };

  let lastGroup = "";
  return (
    <>
      <button type="button" className="scrim" aria-label="Close" onClick={onClose} />
      <div className="v3-palette" role="dialog" aria-modal="true" aria-label="Search and commands">
        <div className="q">
          <Icon name="search" />
          <input
            // biome-ignore lint/a11y/noAutofocus: the palette exists to be typed into
            autoFocus
            placeholder="Job code, name, phone or page"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            aria-label="Search"
          />
        </div>
        <ul ref={listRef}>
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? <li className="grp">{it.group}</li> : null;
            lastGroup = it.group;
            return (
              <Frag key={it.key}>
                {head}
                <li>
                  <button
                    type="button"
                    data-hot={i === hot ? "" : undefined}
                    onMouseEnter={() => setHot(i)}
                    onClick={() => pick(it)}
                  >
                    <Icon name={it.icon} />
                    <span className="trunc">{it.label}</span>
                    {it.meta && <span className="pal-meta">{it.meta}</span>}
                  </button>
                </li>
              </Frag>
            );
          })}
          {!items.length && (
            <li className="muted pal-empty">
              {q.trim().length < 2 ? "Type at least 2 characters" : "No matches"}
            </li>
          )}
        </ul>
      </div>
    </>
  );
}

function Frag({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
