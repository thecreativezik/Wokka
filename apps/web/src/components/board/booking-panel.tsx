"use client";

import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { toast } from "@ui-sdk/react/toast";
import type {
  AppConfig,
  CatalogueResponse,
  JobDetail,
  QuoteResponse,
  RateItem,
  ServiceCategory,
  Site,
} from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { bookJob, getQuote, loadCatalogue } from "@/lib/actions";
import { addDays, dayRel, dayShort, daysBetween, ghs, isoAt, localTime } from "@/lib/format";
import { ChevronDown, MinusIcon, PlusIcon, Spinner } from "../ui";
import { Head } from "./job-panel";
import { PAID_TEXT, PayStep } from "./pay-step";

export type BookingPayload = { siteId?: string; date?: string };

/** Booking rules from the API: 07:00–18:00 starts, 2 hours' notice, up to 60 days ahead. */
export const HOURS = Array.from({ length: 11 }, (_, i) => `${String(7 + i).padStart(2, "0")}:00`);
const NOTICE_MS = 2 * 60 * 60 * 1000;
const DAYS_AHEAD = 30;

/** Sensible starting quantities by rate item code; anything else starts at zero. */
export const DEFAULTS: Record<string, number> = {
  standard_room: 2,
  standard_bathroom: 1,
  standard_kitchen: 1,
  wash_fold: 5,
};

export const catalogueCache = new Map<string, CatalogueResponse>();

function firstFreeHour(date: string, today: string, now: Date) {
  return HOURS.find((h) => !tooSoon(date, h, today, now)) ?? null;
}
function tooSoon(date: string, hour: string, today: string, now: Date) {
  if (date !== today) return false;
  return Date.parse(isoAt(date, hour)) - now.getTime() < NOTICE_MS;
}
const unitLabel = (item: RateItem) =>
  ({
    per_room: "per room",
    per_kg: "per kg",
    per_item: "each",
    per_job: "per visit",
    per_load: "per load",
    per_sqm: "per m²",
    per_hour: "per hour",
  })[item.unit];

export function BookingPanel({
  payload,
  sites,
  businessId,
  today,
  userPhone,
  demo,
  close,
}: {
  payload: BookingPayload;
  sites: Site[];
  businessId: string;
  today: string;
  userPhone: string | null;
  demo: AppConfig["demo"];
  close: () => void;
}) {
  const router = useRouter();
  const bookable = sites.filter((s) => s.zone);
  const now = useMemo(() => new Date(), []);
  const firstDate =
    payload.date && payload.date >= today
      ? payload.date
      : firstFreeHour(today, today, now)
        ? today
        : addDays(today, 1);

  const [siteId, setSiteId] = useState(
    payload.siteId && bookable.some((s) => s.id === payload.siteId)
      ? payload.siteId
      : (bookable[0]?.id ?? ""),
  );
  const [date, setDate] = useState(firstDate);
  const [hour, setHour] = useState(() => {
    const preferred = date === today ? null : "09:00";
    return preferred ?? firstFreeHour(date, today, now) ?? "09:00";
  });
  const [catalogue, setCatalogue] = useState<CatalogueResponse | null>(null);
  const [catError, setCatError] = useState<string | null>(null);
  const [categoryCode, setCategoryCode] = useState<string>("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [booking, setBooking] = useState(false);
  const [job, setJob] = useState<JobDetail | null>(null);
  const seq = useRef(0);

  const site = bookable.find((s) => s.id === siteId);
  const zoneId = site?.zone?.id;
  const category: ServiceCategory | undefined = catalogue?.categories.find(
    (c) => c.code === categoryCode,
  );

  // Load the rate card for this site's zone.
  useEffect(() => {
    if (!zoneId) return;
    const cached = catalogueCache.get(zoneId);
    if (cached) {
      setCatalogue(cached);
      return;
    }
    setCatalogue(null);
    loadCatalogue(zoneId).then((res) => {
      if (res.ok) {
        catalogueCache.set(zoneId, res.data);
        setCatalogue(res.data);
      } else setCatError(res.message);
    });
  }, [zoneId]);

  // Pick a category (and its starting quantities) once the rate card is in.
  useEffect(() => {
    if (!catalogue) return;
    const cat =
      catalogue.categories.find((c) => c.code === categoryCode && c.pricingModel === "rate_card") ??
      catalogue.categories.find((c) => c.pricingModel === "rate_card");
    if (!cat) return;
    if (cat.code !== categoryCode) setCategoryCode(cat.code);
    setQty((current) => {
      const next: Record<string, number> = {};
      for (const item of cat.items)
        next[item.id] = current[item.id] ?? DEFAULTS[item.code] ?? (item.isAddon ? 0 : 0);
      if (!Object.values(next).some((v) => v > 0) && cat.items[0])
        next[cat.items[0].id] = cat.items[0].minQuantity;
      return next;
    });
  }, [catalogue, categoryCode]);

  const items = useMemo(
    () =>
      category
        ? category.items
            .filter((i) => (qty[i.id] ?? 0) > 0)
            .map((i) => ({ rateItemId: i.id, quantity: qty[i.id] as number }))
        : [],
    [category, qty],
  );

  // Price it on every change (debounced), straight from the rate card on the server.
  useEffect(() => {
    if (!category || !site || !items.length) {
      setQuote(null);
      return;
    }
    const id = ++seq.current;
    setQuoting(true);
    const t = setTimeout(async () => {
      const res = await getQuote({
        categoryCode: category.code,
        siteId: site.id,
        scheduledStart: isoAt(date, hour),
        items,
      });
      if (id !== seq.current) return;
      setQuoting(false);
      if (res.ok) {
        setQuote(res.data);
        setQuoteError(null);
      } else {
        setQuote(null);
        setQuoteError(res.message);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [category, site, items, date, hour]);

  async function book() {
    if (!category || !site || !items.length) return;
    setBooking(true);
    const res = await bookJob({
      businessId,
      siteId: site.id,
      categoryCode: category.code,
      scheduledStart: isoAt(date, hour),
      items,
    });
    setBooking(false);
    if (res.ok) setJob(res.data);
    else setQuoteError(res.message);
  }

  if (!bookable.length) {
    return (
      <>
        <Head title="Book a visit" onClose={close} />
        <div className="pop-body">
          <div className="callout warn">
            <p>None of your sites can be booked yet.</p>
            <p className="s">
              Wokka is confirming which zone your sites are in. We'll message you on WhatsApp as
              soon as they're ready.
            </p>
          </div>
        </div>
      </>
    );
  }

  if (job?.total) {
    return (
      <>
        <Head
          kicker={`${dayRel(date, today)} · ${hour}`}
          title={`Pay for ${job.category.name.toLowerCase()}`}
          sub={`${job.site.name} · Ref ${job.ref}`}
          onClose={close}
        />
        <div className="pop-body">
          <div className="callout">
            <p>Booked. Pay now to confirm it.</p>
            <p className="s">
              We assign a vetted tasker as soon as it's paid. If you close this, the booking waits
              on your board.
            </p>
          </div>
          <PayStep
            jobId={job.id}
            total={job.total}
            defaultPhone={userPhone}
            demo={demo}
            onPaid={() => {
              toast.success("Paid. Booking confirmed.", { description: PAID_TEXT });
              close();
              router.refresh();
            }}
          />
        </div>
      </>
    );
  }

  const dates = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).filter((d) =>
    firstFreeHour(d, today, now),
  );
  const baseItems = category?.items.filter((i) => !i.isAddon) ?? [];
  const addons = category?.items.filter((i) => i.isAddon) ?? [];

  return (
    <>
      <Head
        kicker={site ? site.name : undefined}
        title="Book a visit"
        sub="Priced instantly from the Wokka rate card"
        onClose={close}
      />
      <div className="pop-body">
        {catalogue && catalogue.categories.length > 1 ? (
          <div className="field">
            <span className="label" id="bk-cat">
              Service
            </span>
            <SegmentedControl
              className="seg"
              value={categoryCode}
              onValueChange={(v) => v && setCategoryCode(v)}
              aria-labelledby="bk-cat"
            >
              <SegmentedControlIndicator />
              {catalogue.categories
                .filter((c) => c.pricingModel === "rate_card")
                .map((c) => (
                  <SegmentedControlItem key={c.code} value={c.code}>
                    {c.name}
                  </SegmentedControlItem>
                ))}
            </SegmentedControl>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="field col-span-2">
            <span className="label" id="bk-site">
              Site
            </span>
            <Choice
              labelledBy="bk-site"
              value={siteId}
              onChange={setSiteId}
              items={sites.map((s) => ({
                value: s.id,
                label: s.zone ? `${s.name} · ${s.zone.name}` : `${s.name} · zone pending`,
                disabled: !s.zone,
              }))}
            />
          </div>
          <div className="field">
            <span className="label" id="bk-date">
              Date
            </span>
            <Choice
              labelledBy="bk-date"
              value={date}
              onChange={(d) => {
                setDate(d);
                if (tooSoon(d, hour, today, now)) setHour(firstFreeHour(d, today, now) ?? hour);
              }}
              items={dates.map((d) => ({
                value: d,
                label:
                  daysBetween(today, d) <= 1 ? `${dayRel(d, today)} · ${dayShort(d)}` : dayShort(d),
              }))}
            />
          </div>
          <div className="field">
            <span className="label" id="bk-time">
              Start
            </span>
            <Choice
              labelledBy="bk-time"
              value={hour}
              onChange={setHour}
              items={HOURS.map((h) => ({
                value: h,
                label: h,
                disabled: tooSoon(date, h, today, now),
              }))}
            />
          </div>
        </div>

        {catError ? (
          <div className="callout bad">
            <p>{catError}</p>
          </div>
        ) : !category ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="sk" style={{ height: 40 }} />
            ))}
          </div>
        ) : (
          <>
            <div>
              <p className="sec-h">
                {category.code.startsWith("laundry")
                  ? "What we're collecting"
                  : "What needs cleaning"}
              </p>
              {baseItems.map((item) => (
                <Stepper
                  key={item.id}
                  item={item}
                  value={qty[item.id] ?? 0}
                  onChange={(v) => setQty((q) => ({ ...q, [item.id]: v }))}
                />
              ))}
            </div>
            {addons.length ? (
              <div>
                <p className="sec-h">Extras</p>
                {addons.map((item) => (
                  <Stepper
                    key={item.id}
                    item={item}
                    value={qty[item.id] ?? 0}
                    onChange={(v) => setQty((q) => ({ ...q, [item.id]: v }))}
                  />
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
      <footer className="pop-foot">
        <div className="min-w-0" aria-live="polite">
          {quote ? (
            <>
              <p
                className="text-[22px] font-extrabold tracking-tight tabular-nums"
                style={{ opacity: quoting ? 0.5 : 1, transition: "opacity 150ms ease-out" }}
              >
                {ghs(quote.total)}
              </p>
              <p className="text-xs text-ink-3">All-in, held until {localTime(quote.expiresAt)}</p>
            </>
          ) : quoteError ? (
            <p className="field-error">{quoteError}</p>
          ) : (
            <p className="text-sm text-ink-3">
              {items.length ? "Pricing…" : "Add something to price it"}
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-primary btn-lg"
          onClick={book}
          disabled={!quote || quoting || booking}
          data-pending={booking || undefined}
        >
          {booking ? <Spinner /> : null}
          Book and pay
        </button>
      </footer>
    </>
  );
}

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
