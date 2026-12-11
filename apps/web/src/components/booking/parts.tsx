"use client";

/** Small controls the booking dialog and the payment step share. */

import type { MomoNetwork, RateItem } from "@wokka/contracts";
import { dayShort, ghs } from "@/lib/format";
import { MinusIcon, PlusIcon } from "../ui";
import { hoursFor, NETWORKS, type Rules, shortName, tooSoon, unitLabel } from "./flow";

export function DayStrip({
  days,
  value,
  onChange,
  today,
  label,
}: {
  days: string[];
  value: string;
  onChange: (d: string) => void;
  today: string;
  label: string;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
    <div className="bk-days" role="group" aria-label={label}>
      {days.map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={d === value}
          aria-label={d === today ? `Today, ${dayShort(d)}` : dayShort(d)}
          className="bk-day"
          onClick={() => onChange(d)}
        >
          <span>{dayShort(d).split(" ")[0]}</span>
          <b>{Number(d.slice(8))}</b>
          {d === today ? <i aria-hidden="true" /> : null}
        </button>
      ))}
    </div>
  );
}

export function TimeGrid({
  date,
  today,
  value,
  onChange,
  label,
  rules,
}: {
  date: string;
  today: string;
  value: string;
  onChange: (h: string) => void;
  label: string;
  rules: Rules;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
    <div className="bk-times" role="group" aria-label={label}>
      {hoursFor(rules).map((h) => (
        <button
          key={h}
          type="button"
          aria-pressed={h === value}
          disabled={tooSoon(date, h, today, rules)}
          className="bk-time"
          onClick={() => onChange(h)}
        >
          {h}
        </button>
      ))}
    </div>
  );
}

export function Qty({
  item,
  value,
  onChange,
}: {
  item: RateItem;
  value: number;
  onChange: (v: number) => void;
}) {
  const step = item.quantityStep || 1;
  const name = shortName(item);
  return (
    <div className="bk-qty">
      <div className="min-w-0">
        <p className="t">{name}</p>
        <p className="s">
          {ghs(item.unitPrice)} {unitLabel(item)}
          {item.minQuantity > 1 ? ` · min ${item.minQuantity}` : ""}
          {value > 0 ? ` · ${ghs({ amount: item.unitPrice.amount * value })}` : ""}
        </p>
      </div>
      <div className="bk-step">
        <button
          type="button"
          aria-label={`Fewer: ${name}`}
          disabled={value <= 0}
          onClick={() => onChange(value - step)}
        >
          <MinusIcon size={15} />
        </button>
        <output aria-live="polite" aria-label={name}>
          {value}
        </output>
        <button
          type="button"
          aria-label={`More: ${name}`}
          disabled={value >= (item.maxQuantity ?? 99)}
          onClick={() => onChange(value + step)}
        >
          <PlusIcon size={15} />
        </button>
      </div>
    </div>
  );
}

export function NetworkPick({
  value,
  onChange,
}: {
  value: MomoNetwork;
  onChange: (n: MomoNetwork) => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
    <div className="bk-nets" role="group" aria-label="Network">
      {NETWORKS.map((n) => (
        <button
          key={n.value}
          type="button"
          aria-pressed={n.value === value}
          className="bk-net"
          onClick={() => onChange(n.value)}
        >
          <i style={{ background: n.dot }} aria-hidden="true" />
          {n.label}
        </button>
      ))}
    </div>
  );
}
