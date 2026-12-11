"use client";

/**
 * Booking logic for the "Book a visit" dialog and the job panel's payment step: the rate card,
 * a live quote, booking, and mobile money followed until the network settles it.
 */

import type {
  CatalogueResponse,
  JobDetail,
  MomoNetwork,
  Payment,
  QuoteResponse,
  RateItem,
  ServiceCategory,
  Site,
} from "@wokka/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  bookJob,
  checkPayment,
  getQuote,
  loadCatalogue,
  payForJob,
  sendPaymentCode,
} from "@/lib/actions";
import { addDays, dayRel, ghs, isoAt } from "@/lib/format";

export type BookingPayload = { siteId?: string; date?: string };

/** Booking rules from the API: 07:00–18:00 starts, 2 hours' notice. We offer the next 30 days. */
export const HOURS = Array.from({ length: 11 }, (_, i) => `${String(7 + i).padStart(2, "0")}:00`);
const NOTICE_MS = 2 * 60 * 60 * 1000;
const DAYS_AHEAD = 30;
const POLL_MS = 3000;
const GIVE_UP_MS = 3 * 60 * 1000;

/** Sensible starting quantities by rate item code; anything else starts at zero. */
export const DEFAULTS: Record<string, number> = {
  standard_room: 2,
  standard_bathroom: 1,
  standard_kitchen: 1,
  wash_fold: 5,
};

export const catalogueCache = new Map<string, CatalogueResponse>();

export const tooSoon = (date: string, hour: string, today: string) =>
  date === today && Date.parse(isoAt(date, hour)) - Date.now() < NOTICE_MS;
export const firstHour = (date: string, today: string) =>
  HOURS.find((h) => !tooSoon(date, h, today)) ?? null;
const bookableDays = (today: string) =>
  Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).filter((d) =>
    firstHour(d, today),
  );

/** "today", "tomorrow" or "on Mon 14 Dec", for use inside a sentence. */
export const dayPhrase = (d: string, today: string) => {
  const r = dayRel(d, today);
  return /^(Today|Tomorrow)$/.test(r) ? r.toLowerCase() : `on ${r}`;
};

export const NETWORKS: { value: MomoNetwork; label: string; dot: string }[] = [
  { value: "mtn", label: "MTN", dot: "#FFCB05" },
  { value: "telecel", label: "Telecel", dot: "#E30613" },
  { value: "airteltigo", label: "AirtelTigo", dot: "#1F4E9C" },
];

export const unitLabel = (i: RateItem) =>
  ({
    per_room: "per room",
    per_kg: "per kg",
    per_item: "each",
    per_job: "per visit",
    per_load: "per load",
    per_sqm: "per m²",
    per_hour: "per hour",
  })[i.unit];
export const shortName = (i: RateItem) =>
  i.name.replace(/, per room$/i, "").replace(/^Standard clean$/i, "Rooms");
export const localPhone = (e164: string | null) => (e164 ? `0${e164.replace(/^\+233/, "")}` : "");

/** Error codes the API returns, in words a business owner can act on. */
const friendly = (code: string, message: string) =>
  code === "price_changed"
    ? "Prices have changed since you booked. Close this and book again to get the new price."
    : code === "payments_unavailable"
      ? "Mobile money payments are switched off right now. Your booking is saved; try again later."
      : code === "already_paid"
        ? "This booking is already paid."
        : message;

export function useCatalogue(zoneId: string | undefined) {
  const [cat, setCat] = useState<CatalogueResponse | null>(
    zoneId ? (catalogueCache.get(zoneId) ?? null) : null,
  );
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!zoneId) return;
    const hit = catalogueCache.get(zoneId);
    if (hit) {
      setCat(hit);
      return;
    }
    setCat(null);
    setError(null);
    loadCatalogue(zoneId).then((r) => {
      if (r.ok) {
        catalogueCache.set(zoneId, r.data);
        setCat(r.data);
      } else setError(r.message);
    });
  }, [zoneId]);
  return { cat, error };
}

/** What, where, when and how much. */
export function useBooking({
  sites,
  payload,
  today,
}: {
  sites: Site[];
  payload: BookingPayload;
  today: string;
}) {
  const bookable = sites.filter((s) => s.zone);
  const days = useMemo(() => bookableDays(today), [today]);
  const [site, setSite] = useState(
    payload.siteId && bookable.some((s) => s.id === payload.siteId)
      ? payload.siteId
      : (bookable[0]?.id ?? ""),
  );
  const [date, setDate] = useState(() =>
    payload.date && days.includes(payload.date)
      ? payload.date
      : days[0] === today && days[1]
        ? days[1]
        : (days[0] ?? today),
  );
  const [hour, setHour] = useState("09:00");
  const [code, setCode] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const siteObj = bookable.find((s) => s.id === site);
  const { cat: catalogue, error: catalogueError } = useCatalogue(siteObj?.zone?.id);
  const cats = (catalogue?.categories ?? []).filter((c) => c.pricingModel === "rate_card");
  const category: ServiceCategory | undefined = cats.find((c) => c.code === code) ?? cats[0];

  // Starting quantities the first time a category is shown, with at least one thing to clean.
  const seeded = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!category) return;
    if (category.code !== code) setCode(category.code);
    if (seeded.current.has(category.code)) return;
    seeded.current.add(category.code);
    setQty((cur) => {
      const next = { ...cur };
      for (const i of category.items)
        if (next[i.id] === undefined) next[i.id] = DEFAULTS[i.code] ?? 0;
      const first = category.items[0];
      if (first && !category.items.some((i) => (next[i.id] ?? 0) > 0))
        next[first.id] = first.minQuantity;
      return next;
    });
  }, [category, code]);

  useEffect(() => {
    if (tooSoon(date, hour, today)) setHour(firstHour(date, today) ?? hour);
  }, [date, hour, today]);

  const items = useMemo(
    () =>
      category
        ? category.items
            .filter((i) => (qty[i.id] ?? 0) > 0)
            .map((i) => ({ rateItemId: i.id, quantity: qty[i.id] as number }))
        : [],
    [category, qty],
  );
  const quote = useQuote(category?.code, siteObj?.id, date, hour, items);
  const setItem = (item: RateItem, v: number) => {
    let n = Math.max(0, Math.min(item.maxQuantity ?? 99, v));
    // Below the item's minimum it isn't bookable: step straight to the minimum or to zero.
    if (n > 0 && n < item.minQuantity) n = n > (qty[item.id] ?? 0) ? item.minQuantity : 0;
    setQty((q) => ({ ...q, [item.id]: n }));
  };
  const summary = category
    ? category.items
        .filter((i) => (qty[i.id] ?? 0) > 0)
        .map((i) =>
          i.unit === "per_kg" ? `${qty[i.id]} kg` : `${qty[i.id]} ${shortName(i).toLowerCase()}`,
        )
        .join(", ")
    : "";
  return {
    bookable,
    site,
    setSite,
    siteObj,
    days,
    date,
    setDate,
    hour,
    setHour,
    cats,
    catalogueError,
    category,
    setCode,
    qty,
    setItem,
    items,
    quote,
    summary,
  };
}

/** Prices the booking on every change (debounced), straight from the rate card on the server. */
function useQuote(
  categoryCode: string | undefined,
  siteId: string | undefined,
  date: string,
  hour: string,
  items: { rateItemId: string; quantity: number }[],
) {
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const key = JSON.stringify([categoryCode, siteId, date, hour, items]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: key captures every input
  useEffect(() => {
    if (!categoryCode || !siteId || !items.length) {
      setQuote(null);
      return;
    }
    const id = ++seq.current;
    setPending(true);
    const t = setTimeout(async () => {
      const r = await getQuote({ categoryCode, siteId, scheduledStart: isoAt(date, hour), items });
      if (id !== seq.current) return;
      setPending(false);
      if (r.ok) {
        setQuote(r.data);
        setError(null);
      } else {
        setQuote(null);
        setError(r.message);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [key]);
  return { quote, pending, error };
}

type PayPhase = "idle" | "booking" | "sending" | "waiting" | "otp" | "paid";

/** Book (when needed), send the mobile money prompt, then follow the payment until it settles. */
export function usePay(businessId: string, existing: JobDetail | null = null) {
  const [phase, setPhase] = useState<PayPhase>("idle");
  const [job, setJob] = useState<JobDetail | null>(existing);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const fail = useCallback((msg: string) => {
    setError(msg);
    setPhase("idle");
  }, []);

  useEffect(() => {
    if (phase !== "waiting" || !payment) return;
    const started = Date.now();
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const r = await checkPayment(payment.id);
      if (stop) return;
      if (!r.ok) return fail(r.message);
      if (r.data.status === "succeeded") return setPhase("paid");
      if (r.data.status === "failed")
        return fail(r.data.failureReason ?? "The payment didn't go through.");
      if (r.data.nextAction === "enter_otp") {
        setPayment(r.data);
        return setPhase("otp");
      }
      if (Date.now() - started > GIVE_UP_MS)
        return fail(
          "We didn't hear back from your network. If you approved it, the booking updates on its own; otherwise try again.",
        );
      t = setTimeout(tick, POLL_MS);
    };
    t = setTimeout(tick, POLL_MS);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [phase, payment, fail]);

  function settle(p: Payment) {
    setPayment(p);
    if (p.status === "succeeded") return setPhase("paid");
    if (p.status === "failed") return fail(p.failureReason ?? "The payment didn't go through.");
    setPhase(p.nextAction === "enter_otp" ? "otp" : "waiting");
  }

  async function book(input: {
    siteId: string;
    categoryCode: string;
    date: string;
    hour: string;
    items: { rateItemId: string; quantity: number }[];
  }) {
    setPhase("booking");
    setError(null);
    const r = await bookJob({
      businessId,
      siteId: input.siteId,
      categoryCode: input.categoryCode,
      scheduledStart: isoAt(input.date, input.hour),
      items: input.items,
    });
    if (!r.ok) {
      fail(friendly(r.code, r.message));
      return null;
    }
    setJob(r.data);
    setPhase("idle");
    return r.data;
  }

  async function pay(jobId: string, phone: string, network: MomoNetwork) {
    setPhase("sending");
    setError(null);
    setFieldError(null);
    const r = await payForJob(jobId, phone, network);
    if (!r.ok) {
      setPhase("idle");
      if (r.fields?.phone) return setFieldError(r.fields.phone);
      if (r.code === "unsupported_phone") return setFieldError(r.message);
      return setError(friendly(r.code, r.message));
    }
    settle(r.data);
  }

  async function otp(code: string) {
    if (!payment) return;
    setPhase("sending");
    setFieldError(null);
    const r = await sendPaymentCode(payment.id, code.trim());
    if (!r.ok) {
      setFieldError(r.fields?.otp ?? r.message);
      return setPhase("otp");
    }
    settle(r.data);
  }

  /** Back to the form from a pending prompt, to use another number. */
  const restart = () => {
    setPhase("idle");
    setPayment(null);
  };
  return { phase, job, payment, error, fieldError, book, pay, otp, restart };
}
export type Pay = ReturnType<typeof usePay>;

export const STEPS = [
  {
    key: "service",
    title: "Service",
    question: "What do you need?",
    hint: "Every price comes from the Wokka rate card.",
  },
  {
    key: "when",
    title: "When",
    question: "When should we come?",
    hint: "Visits take about 3 hours. Book at least 2 hours ahead.",
  },
  {
    key: "details",
    title: "Details",
    question: "What needs cleaning?",
    hint: "The price updates as you go.",
  },
  {
    key: "pay",
    title: "Pay",
    question: "Review and pay",
    hint: "You approve the payment on your phone with your PIN.",
  },
] as const;

/** The four steps of a booking, plus who pays and how. */
export function useFlow({
  sites,
  payload,
  today,
  businessId,
  userPhone,
}: {
  sites: Site[];
  payload: BookingPayload;
  today: string;
  businessId: string;
  userPhone: string | null;
}) {
  const b = useBooking({ sites, payload, today });
  const pay = usePay(businessId);
  const [at, setAt] = useState(0);
  const [reached, setReached] = useState(0);
  const [phone, setPhone] = useState(localPhone(userPhone));
  const [network, setNetwork] = useState<MomoNetwork>("mtn");

  const canNext =
    [!!b.category, !!b.site, b.items.length > 0 && !!b.quote.quote, false][at] ?? false;
  const go = (i: number) => {
    if (i < 0 || i > 3) return;
    setAt(i);
    setReached((r) => Math.max(r, i));
  };
  const next = () => canNext && go(at + 1);

  async function payNow() {
    if (!b.category) return;
    const job =
      pay.job ??
      (await pay.book({
        siteId: b.site,
        categoryCode: b.category.code,
        date: b.date,
        hour: b.hour,
        items: b.items,
      }));
    if (job) await pay.pay(job.id, phone, network);
  }

  const values = [
    b.category?.name ?? "",
    b.siteObj ? `${b.siteObj.name} · ${dayRel(b.date, today)} ${b.hour}` : "",
    b.summary,
    b.quote.quote ? ghs(b.quote.quote.total) : "",
  ];
  return {
    b,
    pay,
    at,
    reached,
    go,
    next,
    canNext,
    phone,
    setPhone,
    network,
    setNetwork,
    payNow,
    values,
  };
}
export type Flow = ReturnType<typeof useFlow>;

/** The question for a step, worded for the chosen service. */
export const ask = (f: Flow, i: number) =>
  i === 2 && f.b.category?.code.startsWith("laundry")
    ? "How much laundry?"
    : (STEPS[i]?.question ?? "");

/** True while a payment screen (waiting, Telecel code, confirmed) replaces the form. */
export const inOutcome = (pay: Pay) =>
  pay.phase === "waiting" ||
  pay.phase === "otp" ||
  pay.phase === "paid" ||
  (pay.phase === "sending" && !!pay.payment);
