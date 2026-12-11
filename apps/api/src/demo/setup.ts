import { randomBytes } from "node:crypto";
import { commissionKindFor, priceJob, splitPrice } from "@wokka/core";
import { createServiceClient, type DbConfig } from "@wokka/db";
import type { Actor, AuthUser, DemoSettings, Deps, Split } from "../store/types";
import { demoAvatar, demoPhoto } from "./images";
import { seedMarketplace } from "./marketplace";

export const DEMO_OTP_CODE = "123456";
export const DEMO_FAILING_PHONE = "+233200000000";
export const DEMO_APPROVE_AFTER_SECONDS = 5;

const TASKERS = {
  primary: { phone: "+233200000101", name: "Ama Mensah" },
  standby: { phone: "+233200000102", name: "Kojo Asante" },
} as const;
const TEAM = [
  { phone: "+233200000111", name: "Efua Owusu", role: "admin" as const },
  { phone: "+233200000112", name: "Yaw Boateng", role: "member" as const },
];
const SITES = [
  {
    name: "Unit 3, Oxford Street",
    zone: "osu",
    address: "Oxford Street, Osu",
    rooms: ["Living room", "Bedroom"],
  },
  {
    name: "Airport Residential flat",
    zone: "airport",
    address: "Liberation Road",
    rooms: ["Lounge", "Kitchen"],
  },
  {
    name: "Cantonments townhouse",
    zone: "cantonments",
    address: "Switchback Road",
    rooms: ["Master bedroom", "Bathroom"],
  },
  {
    name: "Labone office",
    zone: "labone",
    address: "Labone Crescent",
    rooms: ["Open office", "Kitchenette"],
  },
];

type Stage =
  | "quoted"
  | "paid"
  | "assigned"
  | "no_show"
  | "in_progress"
  | "completed"
  | "confirmed_rated"
  | "confirmed_auto"
  | "disputed"
  | "cancelled";

/** day offset from today, hour (UTC = Accra), site index, category, stage */
const WEEK: [number, number, number, "cleaning_regular" | "laundry", Stage][] = [
  [-3, 9, 0, "cleaning_regular", "confirmed_rated"],
  [-2, 11, 1, "laundry", "confirmed_auto"],
  [-2, 14, 2, "cleaning_regular", "disputed"],
  [-1, 9, 0, "cleaning_regular", "completed"],
  [0, 9, 1, "cleaning_regular", "in_progress"],
  [0, 11, 3, "cleaning_regular", "no_show"],
  [1, 9, 0, "cleaning_regular", "assigned"],
  [1, 14, 2, "laundry", "paid"],
  [2, 10, 1, "cleaning_regular", "quoted"],
  [3, 9, 3, "cleaning_regular", "cancelled"],
  [3, 14, 0, "laundry", "paid"],
];

type Admin = ReturnType<typeof createServiceClient>;

/** Find or create an auth user (and so a profile) for a phone, then set name and avatar. */
export async function ensureDemoUser(admin: Admin, phone: string, name: string): Promise<string> {
  const found = await admin.from("profiles").select("id").eq("phone", phone).maybeSingle();
  if (found.error) throw new Error(found.error.message);
  let id = found.data?.id;
  if (!id) {
    const created = await admin.auth.admin.createUser({ phone, phone_confirm: true });
    if (created.error || !created.data.user)
      throw new Error(`demo user ${phone}: ${created.error?.message}`);
    id = created.data.user.id;
  }
  const upd = await admin
    .from("profiles")
    .update({ full_name: name, photo_url: demoAvatar(name) })
    .eq("id", id);
  if (upd.error) throw new Error(upd.error.message);
  return id;
}

export function createDemoSettings(config: DbConfig, deps: Omit<Deps, "demo">): DemoSettings {
  const admin = createServiceClient(config);
  const ops: Actor = { kind: "ops", userId: null };

  const ensureUser = (phone: string, name: string) => ensureDemoUser(admin, phone, name);

  async function ensureTaskers() {
    const [zones, cats] = await Promise.all([
      admin.from("zones").select("id").eq("enabled", true),
      admin.from("service_categories").select("id").in("code", ["cleaning_regular", "laundry"]),
    ]);
    if (zones.error || cats.error) throw new Error("demo taskers: catalogue unavailable");
    const ids: Record<keyof typeof TASKERS, string> = { primary: "", standby: "" };
    for (const key of ["primary", "standby"] as const) {
      const t = TASKERS[key];
      const userId = await ensureUser(t.phone, t.name);
      const tasker = await admin
        .from("taskers")
        .upsert({ user_id: userId, status: "active", access_level: 2 }, { onConflict: "user_id" })
        .select("id")
        .single();
      if (tasker.error) throw new Error(tasker.error.message);
      ids[key] = tasker.data.id;
      await admin.from("tasker_zones").upsert(
        zones.data.map((z) => ({ tasker_id: tasker.data.id, zone_id: z.id })),
        { ignoreDuplicates: true },
      );
      await admin.from("tasker_skills").upsert(
        cats.data.map((c) => ({ tasker_id: tasker.data.id, category_id: c.id })),
        { ignoreDuplicates: true },
      );
    }
    return ids;
  }

  const splitFor = (jobId: string, taskerId: string) => splitPriceForTasker(deps, jobId, taskerId);

  async function seed(user: AuthUser) {
    const taskers = await ensureTaskers();
    const card = await deps.data.loadRateCard();
    const now = deps.now();

    const business = await admin
      .from("businesses")
      .insert({ name: "Osu Short Lets (demo)", created_by: user.id })
      .select("id")
      .single();
    if (business.error) throw new Error(business.error.message);
    const businessId = business.data.id;

    for (const m of TEAM) {
      const memberId = await ensureUser(m.phone, m.name);
      if (memberId === user.id) continue;
      await admin
        .from("business_members")
        .upsert(
          { business_id: businessId, user_id: memberId, role: m.role, invited_by: user.id },
          { ignoreDuplicates: true },
        );
    }

    const siteIds: string[] = [];
    for (const s of SITES) {
      const zone = card.zones.find((z) => z.code === s.zone);
      const site = await admin
        .from("sites")
        .insert({
          business_id: businessId,
          name: s.name,
          address_text: s.address,
          zone_id: zone?.id ?? null,
        })
        .select("id")
        .single();
      if (site.error) throw new Error(site.error.message);
      siteIds.push(site.data.id);
    }

    const itemId = (code: string) => {
      const item = card.items.find((i) => i.code === code && i.zoneId === null);
      if (!item) throw new Error(`rate card has no ${code}`);
      return item.id;
    };
    const basket = (category: string, n: number) =>
      category === "laundry"
        ? [
            { rateItemId: itemId("wash_fold"), quantity: 4 + n },
            { rateItemId: itemId("addon_pickup"), quantity: 1 },
          ]
        : [
            { rateItemId: itemId("standard_room"), quantity: 2 + (n % 3) },
            { rateItemId: itemId("standard_bathroom"), quantity: 1 + (n % 2) },
            { rateItemId: itemId("addon_linen_change"), quantity: 2 },
          ];

    const jobIds: string[] = [];
    for (const [n, [day, hour, siteIndex, category, stage]] of WEEK.entries()) {
      const start = new Date(now);
      start.setUTCDate(start.getUTCDate() + day);
      start.setUTCHours(hour, 0, 0, 0);
      const site = SITES[siteIndex] ?? SITES[0];
      const zoneId = card.zones.find((z) => z.code === site?.zone)?.id ?? "";
      const priced = priceJob(card, { categoryCode: category, zoneId, items: basket(category, n) });
      const jobId = await deps.jobs.create({
        customerUserId: user.id,
        businessId,
        siteId: siteIds[siteIndex] ?? "",
        scheduledStart: start.toISOString(),
        quoteExpiresAt: new Date(now.getTime() + 3_600_000).toISOString(),
        customerNotes: n % 3 === 0 ? "Key is with the security guard." : null,
        actorKind: "business_member",
        priced,
      });
      jobIds.push(jobId);
      const rooms = site?.rooms ?? ["Room"];
      const photos = (kind: "before" | "after") => rooms.map((r) => demoPhoto(kind, r, jobId));

      if (stage === "quoted") continue;
      if (stage === "cancelled") {
        await deps.jobs.cancel(
          jobId,
          { userId: user.id, actorKind: "business_member" },
          "Guest cancelled the stay",
        );
        continue;
      }
      const reference = `DEMO-${randomBytes(5).toString("hex")}`;
      await deps.payments.create({
        jobId,
        businessId,
        payerUserId: user.id,
        reference,
        amountPesewas: priced.totalPesewas,
      });
      await deps.payments.applyResult(reference, {
        status: "succeeded",
        amountPesewas: priced.totalPesewas,
        feePesewas: Math.round((priced.totalPesewas * 195) / 10_000),
        paidAt: now.toISOString(),
        message: "Demo: approved",
        raw: { demo: true },
      });
      if (stage === "paid") continue;

      await deps.lifecycle.assign(
        jobId,
        taskers.primary,
        await splitFor(jobId, taskers.primary),
        ops,
        "dispatched",
      );
      if (stage === "no_show") {
        await deps.lifecycle.replaceNoShow(
          jobId,
          taskers.standby,
          await splitFor(jobId, taskers.standby),
          ops,
        );
        continue;
      }
      if (stage === "assigned") continue;

      await deps.lifecycle.checkIn(jobId, start, photos("before"));
      if (stage === "in_progress") continue;
      await deps.lifecycle.complete(
        jobId,
        new Date(start.getTime() + 3 * 3_600_000),
        photos("after"),
      );
      if (stage === "completed") continue;

      if (stage === "disputed") {
        await deps.lifecycle.reportIssue(
          jobId,
          "quality",
          "The bathroom mirror and sink were not cleaned.",
          {
            kind: "business_member",
            userId: user.id,
          },
        );
      } else if (stage === "confirmed_rated") {
        await deps.lifecycle.confirm(
          jobId,
          { kind: "business_member", userId: user.id },
          { score: 5, comment: "Spotless, guests noticed." },
          "confirmed by customer",
        );
      } else {
        await deps.lifecycle.confirm(
          jobId,
          { kind: "system", userId: null },
          null,
          "auto-confirmed after 24 hours",
        );
      }
    }
    return { businessId, siteIds, jobIds };
  }

  return {
    otpCode: DEMO_OTP_CODE,
    approvePaymentAfterSeconds: DEMO_APPROVE_AFTER_SECONDS,
    failingPaymentPhone: DEMO_FAILING_PHONE,
    paymentOtpCode: DEMO_OTP_CODE,
    ensureTaskers,
    seed,
    seedMarketplace: () => seedMarketplace(admin, deps, ensureTaskers),
  };
}

export { splitPriceForTasker };

/** The commission split for giving `jobId` to `taskerId`, per the current rules. */
async function splitPriceForTasker(
  deps: Pick<Deps, "lifecycle">,
  jobId: string,
  taskerId: string,
): Promise<Split> {
  const job = await deps.lifecycle.get(jobId);
  if (!job?.pricePesewas) throw new Error(`job ${jobId} has no price`);
  const agency = await deps.lifecycle.taskerAgency(taskerId);
  const rule = await deps.lifecycle.commissionRule(
    commissionKindFor({ isRecurring: false, taskerAgencyId: agency }),
  );
  const { commissionPesewas, payoutPesewas } = splitPrice(job.pricePesewas, rule.rateBps);
  return { commissionRuleId: rule.id, commissionPesewas, payoutPesewas };
}
