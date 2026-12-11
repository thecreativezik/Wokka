"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { toast } from "@ui-sdk/react/toast";
import type { CatalogueResponse, Schedule } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { changeSchedule, createSchedule, loadCatalogue } from "@/lib/actions";
import { addDays, dayShort, ghs, localDate, localTime } from "@/lib/format";
import { Choice, Stepper } from "../board/controls";
import { Head } from "../board/job-panel";
import { catalogueCache, DEFAULTS, hoursFor } from "../booking/flow";
import { useShell } from "../shell/shell";
import { PlusIcon, Spinner } from "../ui";

const DAYS = [
  { n: 1, short: "Mon" },
  { n: 2, short: "Tue" },
  { n: 3, short: "Wed" },
  { n: 4, short: "Thu" },
  { n: 5, short: "Fri" },
  { n: 6, short: "Sat" },
  { n: 0, short: "Sun" },
];
const daysLabel = (days: number[]) => {
  if (days.length === 7) return "Every day";
  const set = new Set(days);
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return "Weekdays";
  return `Every ${DAYS.filter((d) => set.has(d.n))
    .map((d) => d.short)
    .join(", ")}`;
};

/** Recurring visits: the same clean on the same days, priced from the rate card per visit. */
export function SchedulesView({
  schedules,
  itemNames,
}: {
  schedules: Schedule[];
  itemNames: Record<string, string>;
}) {
  const { business } = useShell();
  return (
    <main className="shell-main">
      <div className="page-head">
        <div>
          <p className="eyebrow">{business.name}</p>
          <h1>Schedules</h1>
        </div>
        <NewSchedule />
      </div>
      {schedules.length ? (
        <section className="cards" aria-label="Recurring visits">
          {schedules.map((s) => (
            <ScheduleCard key={s.id} s={s} itemNames={itemNames} />
          ))}
        </section>
      ) : (
        <section className="surface panel-msg" aria-label="No schedules">
          <h2>No recurring visits yet</h2>
          <p>
            Set the same clean to repeat on the days you choose. Each visit is booked automatically,
            with the same tasker where possible, and you pay per visit.
          </p>
          <NewSchedule label="Set up a schedule" />
        </section>
      )}
      <p className="note">
        You pay for each visit when it is booked, at the same rate-card price as a one-off visit. A
        lower recurring rate comes with the business plan.
      </p>
    </main>
  );
}

function ScheduleCard({ s, itemNames }: { s: Schedule; itemNames: Record<string, string> }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function apply(change: { status: "active" | "paused" } | { end: true }) {
    setPending(true);
    const res = await changeSchedule(s.id, change);
    setPending(false);
    if (!res.ok) return toast.error(res.message);
    toast.success(
      "end" in change
        ? "Schedule ended"
        : change.status === "paused"
          ? "Schedule paused"
          : "Schedule resumed",
    );
    router.refresh();
  }
  return (
    <article className="surface card" data-paused={s.status === "paused" || undefined}>
      <div className="card-top">
        <div className="min-w-0">
          <h2>
            {s.category.name} · {s.site.name}
          </h2>
          <p className="muted">
            {s.rule.kind === "weekly" ? daysLabel(s.rule.days) : "After each checkout"} at{" "}
            {s.rule.time}
          </p>
        </div>
        {s.status === "paused" ? (
          <span className="badge t-gray">Paused</span>
        ) : (
          <span className="badge t-green">Active</span>
        )}
      </div>
      <dl className="facts">
        <div>
          <dt>Each visit</dt>
          <dd>
            {s.items
              .map(
                (i) =>
                  `${i.quantity} × ${(itemNames[i.rateItemId] ?? "item").replace(/, per room$/i, "").toLowerCase()}`,
              )
              .join(", ")}
          </dd>
        </div>
        <div>
          <dt>Price per visit</dt>
          <dd>{ghs(s.pricePerVisit)}</dd>
        </div>
        <div>
          <dt>Next visit</dt>
          <dd>
            {s.nextVisitAt
              ? `${dayShort(localDate(s.nextVisitAt))}, ${localTime(s.nextVisitAt)}`
              : s.status === "paused"
                ? "Paused"
                : "None due"}
          </dd>
        </div>
      </dl>
      <div className="card-foot">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={pending}
          onClick={() => apply({ status: s.status === "paused" ? "active" : "paused" })}
        >
          {s.status === "paused" ? "Resume" : "Pause"}
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          disabled={pending}
          onClick={() => apply({ end: true })}
        >
          End schedule
        </button>
      </div>
    </article>
  );
}

function NewSchedule({ label = "New schedule" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} presentation="auto">
      <PopoverTrigger className="btn btn-primary">
        <PlusIcon />
        {label}
      </PopoverTrigger>
      <PopoverContent
        className="pop"
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={16}
      >
        {open ? <ScheduleForm close={() => setOpen(false)} /> : null}
      </PopoverContent>
    </Popover>
  );
}

function ScheduleForm({ close }: { close: () => void }) {
  const router = useRouter();
  const { business, sites, today, rules } = useShell();
  const bookable = sites.filter((s) => s.zone);
  const [siteId, setSiteId] = useState(bookable[0]?.id ?? "");
  const [catalogue, setCatalogue] = useState<CatalogueResponse | null>(null);
  const [code, setCode] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [days, setDays] = useState<number[]>([2]);
  const [time, setTime] = useState("09:00");
  const [startsOn, setStartsOn] = useState(addDays(today, 1));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const site = bookable.find((s) => s.id === siteId);
  const zoneId = site?.zone?.id;

  useEffect(() => {
    if (!zoneId) return;
    const hit = catalogueCache.get(zoneId);
    if (hit) return setCatalogue(hit);
    loadCatalogue(zoneId).then((r) => {
      if (r.ok) {
        catalogueCache.set(zoneId, r.data);
        setCatalogue(r.data);
      } else setError(r.message);
    });
  }, [zoneId]);

  const cats = catalogue?.categories.filter((c) => c.pricingModel === "rate_card") ?? [];
  const cat = cats.find((c) => c.code === code) ?? cats[0];
  useEffect(() => {
    if (!cat) return;
    if (cat.code !== code) setCode(cat.code);
    setQty((cur) =>
      Object.fromEntries(cat.items.map((i) => [i.id, cur[i.id] ?? DEFAULTS[i.code] ?? 0])),
    );
  }, [cat, code]);

  async function submit() {
    if (!site || !cat) return;
    const chosen = cat.items.filter((i) => (qty[i.id] ?? 0) > 0);
    if (!chosen.length) return setError("Add at least one thing to clean.");
    setPending(true);
    setError(null);
    const res = await createSchedule(business.id, {
      siteId: site.id,
      categoryCode: cat.code,
      items: chosen.map((i) => ({ rateItemId: i.id, quantity: qty[i.id] as number })),
      rule: { kind: "weekly", days: [...days].sort(), time },
      startsOn,
      paymentMode: "per_visit",
    });
    setPending(false);
    if (!res.ok) return setError(res.message);
    toast.success("Schedule created", {
      description: `${cat.name} at ${site.name}, ${daysLabel(days).toLowerCase()} at ${time}.`,
    });
    close();
    router.refresh();
  }

  return (
    <>
      <Head title="New schedule" sub="Repeat the same visit on the days you choose" />
      <div className="pop-body">
        {cats.length > 1 ? (
          <div className="field">
            <span className="label" id="sc-cat">
              Service
            </span>
            <SegmentedControl
              className="seg"
              value={cat?.code ?? ""}
              onValueChange={(v) => v && setCode(v)}
              aria-labelledby="sc-cat"
            >
              <SegmentedControlIndicator />
              {cats.map((c) => (
                <SegmentedControlItem key={c.code} value={c.code}>
                  {c.name}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        ) : null}
        <div className="field">
          <span className="label" id="sc-site">
            Site
          </span>
          <Choice
            labelledBy="sc-site"
            value={siteId}
            onChange={setSiteId}
            items={bookable.map((s) => ({ value: s.id, label: s.name }))}
          />
        </div>
        <fieldset className="field m-0 border-0 p-0">
          <legend className="label mb-1.5">Repeat on</legend>
          <div className="day-chips">
            {DAYS.map((d) => {
              const on = days.includes(d.n);
              return (
                <button
                  key={d.n}
                  type="button"
                  className="day-chip"
                  aria-pressed={on}
                  onClick={() =>
                    setDays((cur) => (on ? cur.filter((x) => x !== d.n) : [...cur, d.n]))
                  }
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <div className="field">
            <span className="label" id="sc-time">
              Start time
            </span>
            <Choice
              labelledBy="sc-time"
              value={time}
              onChange={setTime}
              items={hoursFor(rules).map((h) => ({ value: h, label: h }))}
            />
          </div>
          <div className="field">
            <span className="label" id="sc-start">
              First visit from
            </span>
            <Choice
              labelledBy="sc-start"
              value={startsOn}
              onChange={setStartsOn}
              items={Array.from({ length: 21 }, (_, i) => addDays(today, i + 1)).map((d) => ({
                value: d,
                label: dayShort(d),
              }))}
            />
          </div>
        </div>
        {cat ? (
          <div>
            <p className="sec-h">Each visit</p>
            {cat.items.map((item) => (
              <Stepper
                key={item.id}
                item={item}
                value={qty[item.id] ?? 0}
                onChange={(v) => setQty((q) => ({ ...q, [item.id]: v }))}
              />
            ))}
          </div>
        ) : (
          <span className="sk" style={{ height: 120 }} />
        )}
        {error ? (
          <div className="callout bad" role="alert">
            <p>{error}</p>
          </div>
        ) : null}
      </div>
      <footer className="pop-foot">
        <button type="button" className="btn btn-quiet" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={submit}
          disabled={pending || !cat || !days.length}
          data-pending={pending || undefined}
        >
          {pending ? <Spinner /> : null}
          Create schedule
        </button>
      </footer>
    </>
  );
}
