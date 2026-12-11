"use client";

/** Form controls the schedule editor uses: a rate-card quantity stepper and a select. */

import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import type { RateItem } from "@wokka/contracts";
import { ghs } from "@/lib/format";
import { unitLabel } from "../booking/flow";
import { ChevronDown, MinusIcon, PlusIcon } from "../ui";

export function Stepper({
  item,
  value,
  onChange,
}: {
  item: RateItem;
  value: number;
  onChange: (v: number) => void;
}) {
  const max = item.maxQuantity ?? 99;
  return (
    <div className="stepper">
      <div className="tx">
        <p className="t">{item.name}</p>
        <p className="s">
          {ghs(item.unitPrice)} {unitLabel(item)}
          {item.minQuantity > 1 ? ` · min ${item.minQuantity}` : ""}
        </p>
      </div>
      <NumberInput
        value={value}
        min={0}
        max={max}
        step={item.quantityStep}
        onValueChange={(v) => {
          let next = v ?? 0;
          // Below the item's minimum it isn't bookable: step straight to the minimum or to zero.
          if (next > 0 && next < item.minQuantity) next = next > value ? item.minQuantity : 0;
          onChange(next);
        }}
        aria-label={item.name}
      >
        <NumberInputGroup>
          <NumberInputDecrement aria-label={`Fewer: ${item.name}`}>
            <MinusIcon size={15} />
          </NumberInputDecrement>
          <NumberInputControl inputMode="numeric" />
          <NumberInputIncrement aria-label={`More: ${item.name}`}>
            <PlusIcon size={15} />
          </NumberInputIncrement>
        </NumberInputGroup>
      </NumberInput>
    </div>
  );
}

export function Choice({
  value,
  onChange,
  items,
  labelledBy,
}: {
  value: string;
  onChange: (v: string) => void;
  items: { value: string; label: string; disabled?: boolean }[];
  labelledBy: string;
}) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(v) => typeof v === "string" && onChange(v)}
      presentation="auto"
    >
      <SelectTrigger className="select-trigger" aria-labelledby={labelledBy}>
        <SelectValue />
        <ChevronDown />
      </SelectTrigger>
      <SelectContent className="select-content">
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value} disabled={i.disabled} className="select-item">
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
