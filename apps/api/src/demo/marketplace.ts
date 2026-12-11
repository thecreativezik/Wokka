import { commissionKindFor, type PricedJob, priceJob, splitPrice } from "@wokka/core";
import type { createServiceClient } from "@wokka/db";
import type { Deps } from "../store/types";
import { demoPhoto } from "./images";
import { ensureDemoUser } from "./setup";

/**
 * The ops console's demo marketplace: taskers at every stage, individual and business
 * customers, about four weeks of jobs, and the scenarios in docs/demo-scenarios.md.
 *
 * Every job's whole story is planned, then only the steps already in the past are played, so the
 * state matches the real clock: this morning's jobs are done, this afternoon's are assigned,
 * next week's are paid. Data is deterministic apart from "now".
 */

type Admin = ReturnType<typeof createServiceClient>;
type Step = Record<string, unknown> & { do: string; at: string };

const ZONES = ["east_legon", "airport", "cantonments", "osu", "labone"] as const;

const TASKERS: [
  name: string,
  status: "active" | "suspended" | "applicant" | "vetting",
  zones: string[],
  laundry: boolean,
][] = [
  ["Akosua Boateng", "active", ["east_legon", "airport"], true],
  ["Yaw Owusu", "active", ["cantonments", "osu"], false],
  ["Abena Osei", "active", ["osu", "labone"], true],
  ["Kwabena Darko", "active", ["airport"], false],
  ["Esi Mensah", "active", ["east_legon"], true],
  ["Adwoa Sarpong", "active", ["labone", "cantonments"], true],
  ["Kwame Ofori", "active", ["osu", "airport", "labone"], false],
  ["Afua Agyeman", "active", ["east_legon", "cantonments"], true],
  ["Nana Ama Frimpong", "active", ["airport", "osu"], true],
  ["Comfort Tetteh", "active", ["labone"], false],
  ["Gifty Addo", "active", ["cantonments"], true],
  ["Patience Lamptey", "active", ["osu"], true],
  ["Mercy Ansah", "active", ["east_legon", "labone"], false],
  ["Felicia Badu", "active", ["airport", "cantonments"], true],
  ["Grace Amoah", "active", ["osu", "east_legon"], false],
  ["Doris Owusu-Ansah Boakye", "active", ["labone", "osu"], true],
  ["Joyce Adjei", "active", ["airport"], true],
  ["Vida Mensah-Bonsu", "active", ["cantonments", "airport"], false],
  ["Rebecca Agyei", "active", ["east_legon"], true],
  ["Hannah Nkrumah", "active", ["osu", "labone"], false],
  ["Priscilla Dankwa", "suspended", ["airport"], true],
  ["Mavis Acheampong", "suspended", ["east_legon"], false],
  ["Sandra Opoku", "applicant", ["osu"], true],
  ["Bernice Gyamfi", "applicant", ["labone"], false],
  ["Josephine Quartey-Papafio", "applicant", ["cantonments", "osu"], true],
  ["Eunice Kyei", "vetting", ["airport"], true],
  ["Rose Boakye", "vetting", ["east_legon", "airport"], false],
  ["Theresa Owusu", "vetting", ["labone"], true],
];

const INDIVIDUALS: [name: string, zone: string, site: string][] = [
  ["Selasi Agbeko", "east_legon", "Home, Lagos Avenue"],
  ["Kwesi Mensah", "airport", "Flat 12, Airport Hills"],
  ["Naa Adjeley Lamptey", "osu", "House by Danquah Circle"],
  ["Kobby Asare", "labone", "Labone 2nd Lane apartment"],
  ["Dzifa Kpodo", "cantonments", "Cantonments villa"],
  ["Ekow Baidoo", "east_legon", "American House flat"],
  ["Araba Hagan", "airport", "Airport Residential house"],
  ["Nii Armah Tagoe", "osu", "Oxford Street studio"],
  ["Elikem Adzaho", "labone", "Labone townhouse"],
  ["Maame Serwaa Ampofo-Mensah", "east_legon", "Trasacco Valley home"],
  ["Jojo Quansah", "cantonments", "Embassy Gardens apartment"],
  ["Ewurabena Sackey", "osu", "Osu RE apartment"],
];

const BUSINESSES: [name: string, owner: string, ownerPhone: string, sites: [string, string][]][] = [
  [
    "Osu Short Lets",
    "Efua Owusu",
    "+233200000111",
    [
      ["Osu flat", "osu"],
      ["Oxford Street studio 2", "osu"],
      ["Labone loft", "labone"],
    ],
  ],
  [
    "Cantonments Co-Work",
    "Michael Darko",
    "+233202100002",
    [
      ["Main floor", "cantonments"],
      ["Meeting suites", "cantonments"],
    ],
  ],
  ["Labone Dental Clinic", "Dr Adwoa Pinkrah", "+233202100003", [["Clinic", "labone"]]],
  [
    "Airport View Apartments",
    "Samuel Ofosu-Appiah",
    "+233202100004",
    [
      ["Block A", "airport"],
      ["Block B", "airport"],
      ["Penthouse", "airport"],
      ["Show flat", "airport"],
    ],
  ],
  [
    "East Legon Fitness",
    "Abigail Tetteh",
    "+233202100005",
    [
      ["Gym floor", "east_legon"],
      ["Changing rooms", "east_legon"],
    ],
  ],
  ["Kozo Café Osu", "Kofi Boadu", "+233202100006", [["Café", "osu"]]],
];

const COMMENTS = [
  "Spotless, guests noticed.",
  "On time and very thorough.",
  "Good job, the kitchen shines.",
  "She even arranged the cushions. Very neat",
  "Fast and friendly.",
  null,
  null,
];

/** Small deterministic PRNG so the demo data is the same every time. */
function prng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Tasker = { id: string; zones: string[]; laundry: boolean; name: string };
type Site = { id: string; zone: string; name: string };
type Customer = { userId: string; businessId: string | null; sites: Site[]; name: string };
type Outcome = "rated" | "auto" | "dispute" | "damage" | "no_show" | "cancel" | "expire" | "open";
type Plan = {
  customer: Customer;
  site: Site;
  category: "cleaning_regular" | "laundry";
  start: Date;
  priced: PricedJob;
  outcome: Outcome;
  failFirst: boolean;
  score?: number;
  comment?: string | null;
  ref?: string;
  tasker?: Tasker;
  standby?: Tasker;
  note?: string;
};

const REFERENCE_REF = "WK-48213";

/** Shared lookups and helpers for both seeding steps. */
async function context(
  admin: Admin,
  deps: Omit<Deps, "demo">,
  ensureTaskers: () => Promise<{ primary: string; standby: string }>,
) {
  const rand = prng(48213);
  const now = deps.now();
  const card = await deps.data.loadRateCard();
  const rule = await deps.lifecycle.commissionRule(
    commissionKindFor({ isRecurring: false, taskerAgencyId: null }),
  );
  const core = await ensureTaskers();
  await admin.from("taskers").update({ is_demo: true }).in("id", [core.primary, core.standby]);
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  return {
    admin,
    rand,
    now,
    card,
    rule,
    today,
    ama: {
      id: core.primary,
      zones: ["osu", "labone", "airport"],
      laundry: true,
      name: "Ama Mensah",
    } as Tasker,
    kojo: { id: core.standby, zones: [...ZONES], laundry: true, name: "Kojo Asante" } as Tasker,
    pick: <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T,
    zoneId: (code: string) => card.zones.find((z) => z.code === code)?.id ?? "",
    categoryId: (code: string) => card.categories.find((c) => c.code === code)?.id ?? "",
    itemId: (code: string) =>
      card.items.find((i) => i.code === code && i.zoneId === null)?.id ?? "",
  };
}
type Ctx = Awaited<ReturnType<typeof context>>;

const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);

/**
 * Plans a job's whole story, plays only the steps already in the past through
 * demo_create_job_story, and returns the new job id.
 */
async function playPlan(ctx: Ctx, plan: Plan, pool: Tasker[]): Promise<string> {
  const { rand, now } = ctx;
  const fits = (not?: string) => {
    const ok = pool.filter(
      (t) =>
        t.zones.includes(plan.site.zone) &&
        (plan.category !== "laundry" || t.laundry) &&
        t.id !== not,
    );
    return ctx.pick(ok.length ? ok : pool.filter((t) => t.id !== not));
  };
  const tasker = plan.tasker ?? fits();
  const standby = plan.standby ?? fits(tasker.id);
  const split = splitPrice(plan.priced.totalPesewas, ctx.rule.rateBps);
  const splitFor = {
    rule: ctx.rule.id,
    commission: split.commissionPesewas,
    payout: split.payoutPesewas,
  };
  const bookedAt = new Date(
    Math.min(
      plus(plan.start, -60 * (24 + Math.floor(rand() * 96))).getTime(),
      plus(now, -30).getTime(),
    ),
  );
  const paidAt = plus(bookedAt, 6 + Math.floor(rand() * 20));
  const assignAt = plus(paidAt, 4 + Math.floor(rand() * 40));
  const checkInAt = plus(plan.start, -5 + Math.floor(rand() * 15));
  const doneAt = plus(plan.start, 150 + Math.floor(rand() * 90));
  const room = plan.category === "laundry" ? "Laundry" : plan.site.name;
  const seedKey = `${plan.site.id}-${plan.start.toISOString()}`;
  const photos = (kind: "before" | "after") => [
    demoPhoto(kind, room, seedKey),
    demoPhoto(kind, "Bathroom", seedKey),
  ];
  const actorKind = plan.customer.businessId ? "business_member" : "customer";
  const iso = (d: Date) => d.toISOString();

  const steps: Step[] = [];
  if (plan.outcome === "cancel") {
    steps.push({
      do: "cancel",
      at: iso(plus(bookedAt, 25)),
      reason: "price_too_high",
      actor_kind: actorKind,
    });
  } else if (plan.outcome !== "expire") {
    steps.push({ do: "pay", at: iso(paidAt), fail_first: plan.failFirst });
    steps.push({ do: "assign", at: iso(assignAt), tasker: tasker.id, ...splitFor });
    if (plan.outcome === "no_show")
      steps.push({
        do: "no_show",
        at: iso(plus(plan.start, -58)),
        standby: standby.id,
        ...splitFor,
      });
    steps.push({ do: "check_in", at: iso(checkInAt), photos: photos("before") });
    steps.push({ do: "complete", at: iso(doneAt), photos: photos("after") });
    if (plan.outcome === "rated" || plan.outcome === "no_show") {
      steps.push({
        do: "confirm",
        at: iso(plus(doneAt, 20 + Math.floor(rand() * 120))),
        score: plan.score ?? 5,
        comment: plan.comment ?? null,
        actor_kind: actorKind,
      });
    } else if (plan.outcome === "auto") {
      steps.push({ do: "auto_confirm", at: iso(plus(doneAt, 24 * 60)) });
    } else if (plan.outcome === "dispute") {
      steps.push({
        do: "report",
        at: iso(plus(doneAt, 17)),
        kind: "quality",
        description: plan.note?.startsWith("Quality")
          ? "Soap marks on the shower glass and the mirror is streaky."
          : "The bathroom wasn't finished properly.",
        actor_kind: actorKind,
      });
    } else if (plan.outcome === "damage") {
      steps.push({
        do: "report",
        at: iso(plus(doneAt, 40)),
        kind: "damage",
        description: "A ceramic vase in the lounge was chipped during the clean.",
        actor_kind: actorKind,
      });
    }
  }
  const happened = steps.filter((s) => new Date(s.at).getTime() <= now.getTime());

  const { data, error } = await ctx.admin.rpc("demo_create_job_story", {
    p_job: {
      customer_user_id: plan.customer.userId,
      business_id: plan.customer.businessId ?? "",
      site_id: plan.site.id,
      category_id: ctx.categoryId(plan.category),
      zone_id: ctx.zoneId(plan.site.zone),
      scheduled_start: iso(plan.start),
      rate_card_id: plan.priced.rateCardId,
      price: plan.priced.totalPesewas,
      booked_at: iso(bookedAt),
      customer_notes: plan.note ?? (rand() < 0.25 ? "Gate code is with the security man." : null),
      source: rand() < 0.7 ? "whatsapp" : "web",
      actor_kind: actorKind,
    } as never,
    p_lines: plan.priced.lines.map((l) => ({
      rate_item_id: l.rateItemId,
      description: l.description,
      unit: l.unit,
      quantity: l.quantity,
      unit_price_pesewas: l.unitPricePesewas,
      total_pesewas: l.totalPesewas,
    })) as never,
    p_steps: happened as never,
  });
  if (error) throw new Error(`demo story: ${error.message}`);
  const jobId = data as string;
  if (plan.ref) {
    const renamed = await ctx.admin.from("jobs").update({ ref: plan.ref }).eq("id", jobId);
    if (renamed.error) throw new Error(`demo ref ${plan.ref}: ${renamed.error.message}`);
  }
  return jobId;
}

/** Taskers, customers, businesses and about four weeks of jobs. Runs once per database. */
async function seedBase(ctx: Ctx) {
  const { admin, rand, pick, zoneId, itemId, card, now, today } = ctx;
  const pool: Tasker[] = [ctx.ama, ctx.kojo];
  const zoneRows = await admin.from("zones").select("id, code");
  const cats = await admin
    .from("service_categories")
    .select("id, code")
    .in("code", ["cleaning_regular", "laundry"]);
  if (zoneRows.error || cats.error) throw new Error("demo marketplace: catalogue unavailable");

  for (const [i, [name, status, zones, laundry]] of TASKERS.entries()) {
    const userId = await ensureDemoUser(admin, `+23320100${String(i + 1).padStart(4, "0")}`, name);
    const row = await admin
      .from("taskers")
      .upsert(
        {
          user_id: userId,
          status,
          access_level: status === "active" ? 1 + (i % 3) : 1,
          is_demo: true,
        },
        { onConflict: "user_id" },
      )
      .select("id")
      .single();
    if (row.error) throw new Error(row.error.message);
    await admin.from("tasker_zones").upsert(
      zoneRows.data
        .filter((z) => zones.includes(z.code))
        .map((z) => ({ tasker_id: row.data.id, zone_id: z.id })),
      {
        ignoreDuplicates: true,
      },
    );
    await admin.from("tasker_skills").upsert(
      cats.data
        .filter((c) => laundry || c.code === "cleaning_regular")
        .map((c) => ({ tasker_id: row.data.id, category_id: c.id })),
      { ignoreDuplicates: true },
    );
    if (status === "active") pool.push({ id: row.data.id, zones, laundry, name });
  }

  const customers: Customer[] = [];
  for (const [i, [name, zone, siteName]] of INDIVIDUALS.entries()) {
    const userId = await ensureDemoUser(admin, `+23320200${String(i + 1).padStart(4, "0")}`, name);
    const site = await admin
      .from("sites")
      .insert({
        owner_user_id: userId,
        name: siteName,
        zone_id: zoneId(zone),
        address_text: siteName,
      })
      .select("id")
      .single();
    if (site.error) throw new Error(site.error.message);
    customers.push({
      userId,
      businessId: null,
      sites: [{ id: site.data.id, zone, name: siteName }],
      name,
    });
  }
  for (const [businessName, owner, phone, sites] of BUSINESSES) {
    const userId = await ensureDemoUser(admin, phone, owner);
    const biz = await admin
      .from("businesses")
      .insert({ name: businessName, created_by: userId, is_demo: true })
      .select("id")
      .single();
    if (biz.error) throw new Error(biz.error.message);
    const siteRows: Site[] = [];
    for (const [siteName, zone] of sites) {
      const site = await admin
        .from("sites")
        .insert({
          business_id: biz.data.id,
          name: siteName,
          zone_id: zoneId(zone),
          address_text: `${siteName}, ${businessName}`,
        })
        .select("id")
        .single();
      if (site.error) throw new Error(site.error.message);
      siteRows.push({ id: site.data.id, zone, name: siteName });
    }
    customers.push({ userId, businessId: biz.data.id, sites: siteRows, name: businessName });
  }

  const basket = (category: string) =>
    category === "laundry"
      ? [
          { rateItemId: itemId("wash_fold"), quantity: 3 + Math.floor(rand() * 8) },
          ...(rand() < 0.6 ? [{ rateItemId: itemId("addon_pickup"), quantity: 1 }] : []),
        ]
      : [
          { rateItemId: itemId("standard_room"), quantity: 1 + Math.floor(rand() * 5) },
          { rateItemId: itemId("standard_bathroom"), quantity: 1 + Math.floor(rand() * 2) },
          ...(rand() < 0.5 ? [{ rateItemId: itemId("standard_kitchen"), quantity: 1 }] : []),
          ...(rand() < 0.4
            ? [{ rateItemId: itemId("addon_linen_change"), quantity: 1 + Math.floor(rand() * 3) }]
            : []),
          ...(rand() < 0.2 ? [{ rateItemId: itemId("addon_fridge"), quantity: 1 }] : []),
        ];

  const plans: Plan[] = [];
  for (let day = -24; day <= 6; day++) {
    const perDay = 4 + Math.floor(rand() * 5);
    for (let n = 0; n < perDay; n++) {
      const customer =
        rand() < 0.65
          ? pick(customers.filter((c) => c.businessId))
          : pick(customers.filter((c) => !c.businessId));
      const site = pick(customer.sites);
      const category = rand() < 0.75 ? "cleaning_regular" : "laundry";
      const start = new Date(today);
      start.setUTCDate(start.getUTCDate() + day);
      start.setUTCHours(7 + Math.floor(rand() * 11), rand() < 0.5 ? 0 : 30, 0, 0);
      const r = rand();
      const outcome: Outcome =
        r < 0.52
          ? "rated"
          : r < 0.75
            ? "auto"
            : r < 0.8
              ? "dispute"
              : r < 0.85
                ? "no_show"
                : r < 0.91
                  ? "cancel"
                  : r < 0.95
                    ? "expire"
                    : "rated";
      plans.push({
        customer,
        site,
        category,
        start,
        priced: priceJob(card, {
          categoryCode: category,
          zoneId: zoneId(site.zone),
          items: basket(category),
        }),
        outcome,
        failFirst: rand() < 0.08,
        score: rand() < 0.85 ? 5 : 4,
        comment: pick(COMMENTS),
      });
    }
  }
  // One open damage case about 36 hours old, so the 48-hour decision clock is running.
  const damage = plans.find(
    (p) =>
      p.start.getTime() < now.getTime() - 34 * 3_600_000 &&
      p.start.getTime() > now.getTime() - 44 * 3_600_000,
  );
  if (damage) damage.outcome = "damage";

  for (const plan of plans) await playPlan(ctx, plan, pool);
  return {
    taskers: TASKERS.length + 2,
    customers: INDIVIDUALS.length + BUSINESSES.length,
    businesses: BUSINESSES.length,
    jobs: plans.length,
  };
}

/** The journeys from docs/demo-scenarios.md, around today. Runs whenever WK-48213 is missing. */
async function seedScenarios(ctx: Ctx): Promise<number> {
  const { admin, today, card, zoneId, itemId } = ctx;
  const exists = await admin.from("jobs").select("id").eq("ref", REFERENCE_REF).maybeSingle();
  if (exists.error) throw new Error(exists.error.message);
  if (exists.data) return 0;

  const biz = await admin
    .from("businesses")
    .select("id, created_by, sites(id, name, zones(code))")
    .eq("name", "Osu Short Lets")
    .eq("is_demo", true)
    .maybeSingle();
  if (biz.error) throw new Error(biz.error.message);
  if (!biz.data?.created_by) return 0;
  const sites = (
    biz.data.sites as { id: string; name: string; zones: { code: string } | null }[]
  ).map((s) => ({
    id: s.id,
    name: s.name,
    zone: s.zones?.code ?? "osu",
  }));
  const osuFlat = sites.find((s) => s.name === "Osu flat") ?? sites[0];
  if (!osuFlat) return 0;
  const efua: Customer = {
    userId: biz.data.created_by,
    businessId: biz.data.id,
    sites,
    name: "Osu Short Lets",
  };

  const reference = [
    { rateItemId: itemId("standard_room"), quantity: 3 },
    { rateItemId: itemId("standard_bathroom"), quantity: 2 },
    { rateItemId: itemId("standard_kitchen"), quantity: 1 },
    { rateItemId: itemId("addon_linen_change"), quantity: 2 },
    { rateItemId: itemId("addon_fridge"), quantity: 1 },
  ];
  const at = (dayOffset: number, hour: number) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() + dayOffset);
    d.setUTCHours(hour, 0, 0, 0);
    return d;
  };
  const scenario = (start: Date, outcome: Outcome, extra: Partial<Plan> = {}): Plan => ({
    customer: efua,
    site: osuFlat,
    category: "cleaning_regular",
    start,
    priced: priceJob(card, {
      categoryCode: "cleaning_regular",
      zoneId: zoneId(osuFlat.zone),
      items: reference,
    }),
    outcome,
    failFirst: false,
    tasker: ctx.ama,
    standby: ctx.kojo,
    ...extra,
  });
  const plans = [
    scenario(at(-1, 8), "rated", {
      ref: REFERENCE_REF,
      score: 5,
      comment: "She even arranged the cushions. Very neat",
      note: "Happy path",
    }),
    scenario(at(-2, 9), "auto", { note: "Silent customer, auto-confirmed" }),
    scenario(at(0, 8), "dispute", { note: "Quality report: soap marks on the shower glass" }),
    scenario(at(0, 9), "no_show", { note: "No-show, Kojo covered" }),
    scenario(at(1, 8), "open", {
      failFirst: true,
      note: "Declined, then paid from another number",
    }),
    scenario(at(2, 10), "cancel", { note: "Cancelled before payment: price_too_high" }),
  ];
  for (const plan of plans) await playPlan(ctx, plan, [ctx.ama, ctx.kojo]);
  return plans.length;
}

export async function seedMarketplace(
  admin: Admin,
  deps: Omit<Deps, "demo">,
  ensureTaskers: () => Promise<{ primary: string; standby: string }>,
) {
  const existing = await admin
    .from("businesses")
    .select("id")
    .eq("name", "Osu Short Lets")
    .eq("is_demo", true)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  const ctx = await context(admin, deps, ensureTaskers);
  const created = existing.data
    ? { taskers: 0, customers: 0, businesses: 0, jobs: 0 }
    : await seedBase(ctx);
  created.jobs += await seedScenarios(ctx);
  return { alreadySeeded: Boolean(existing.data), created };
}
