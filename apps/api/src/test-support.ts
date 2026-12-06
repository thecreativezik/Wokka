import {
  ApiError,
  type JobDetail,
  type MeResponse,
  type Session,
  type Site,
} from "@wokka/contracts";
import type { RateCardSnapshot } from "@wokka/core";
import { createApp } from "./app";
import { HttpError } from "./errors";
import type { ChargeResult, PaymentGateway, VerifyResult } from "./payments/gateway";
import type {
  AuthStore,
  DataStore,
  Deps,
  JobRef,
  JobsStore,
  LifecycleStore,
  PaymentRecord,
  PaymentsStore,
  SiteRef,
  SitesStore,
} from "./store/types";

export const NOW = new Date("2026-12-07T08:00:00Z");

export const ids = {
  user: "11111111-1111-4111-8111-111111111111",
  card: "22222222-2222-4222-8222-222222222222",
  osu: "33333333-3333-4333-8333-333333333333",
  tema: "33333333-3333-4333-8333-333333333334",
  clean: "44444444-4444-4444-8444-444444444444",
  room: "55555555-5555-4555-8555-555555555555",
  roomOsu: "55555555-5555-4555-8555-555555555556",
  fridge: "55555555-5555-4555-8555-555555555557",
  site: "66666666-6666-4666-8666-666666666666",
  siteNoZone: "66666666-6666-4666-8666-666666666667",
  business: "77777777-7777-4777-8777-777777777777",
  otherBusiness: "77777777-7777-4777-8777-777777777778",
  otherSite: "66666666-6666-4666-8666-666666666668",
  otherUser: "11111111-1111-4111-8111-111111111112",
};

export const card: RateCardSnapshot = {
  rateCardId: ids.card,
  zones: [
    { id: ids.osu, code: "osu", name: "Osu", enabled: true },
    { id: ids.tema, code: "tema", name: "Tema", enabled: false },
  ],
  categories: [
    {
      id: ids.clean,
      code: "cleaning_regular",
      name: "Regular cleaning",
      description: null,
      enabled: true,
      pricingModel: "rate_card",
      sortOrder: 10,
    },
  ],
  items: [
    {
      id: ids.room,
      categoryId: ids.clean,
      code: "standard_room",
      name: "Standard clean, per room",
      description: null,
      unit: "per_room",
      unitPricePesewas: 6000,
      minQuantity: 1,
      maxQuantity: 12,
      quantityStep: 1,
      isAddon: false,
      zoneId: null,
      sortOrder: 10,
    },
    {
      id: ids.roomOsu,
      categoryId: ids.clean,
      code: "standard_room",
      name: "Standard clean, per room",
      description: null,
      unit: "per_room",
      unitPricePesewas: 6500,
      minQuantity: 1,
      maxQuantity: 12,
      quantityStep: 1,
      isAddon: false,
      zoneId: ids.osu,
      sortOrder: 10,
    },
    {
      id: ids.fridge,
      categoryId: ids.clean,
      code: "addon_fridge",
      name: "Inside the fridge",
      description: null,
      unit: "per_item",
      unitPricePesewas: 4000,
      minQuantity: 1,
      maxQuantity: 3,
      quantityStep: 1,
      isAddon: true,
      zoneId: null,
      sortOrder: 40,
    },
  ],
};

const session: Session = {
  accessToken: "good-token",
  refreshToken: "refresh-1",
  expiresAt: "2026-12-07T09:00:00.000Z",
};

export function fakeDeps(overrides: Partial<Deps> = {}) {
  let fullName: string | null = null;
  const sites: Record<string, SiteRef> = {
    [ids.site]: { id: ids.site, businessId: ids.business, zoneId: ids.osu },
    [ids.siteNoZone]: { id: ids.siteNoZone, businessId: ids.business, zoneId: null },
    // Visible to the user (e.g. as a tasker) but belongs to a business they're not in.
    [ids.otherSite]: { id: ids.otherSite, businessId: ids.otherBusiness, zoneId: ids.osu },
  };
  const auth: AuthStore = {
    async requestOtp(phone) {
      if (phone === "+233200000099")
        throw new HttpError(429, "otp_rate_limited", "Too many codes.");
    },
    async verifyOtp(_phone, code) {
      if (code !== "123456") throw new HttpError(401, "invalid_code", "Wrong code.");
      return session;
    },
    async refresh(token) {
      if (token !== "refresh-1") throw new HttpError(401, "invalid_refresh_token", "Log in again.");
      return session;
    },
    async verifyAccessToken(token) {
      return token === "good-token" ? ids.user : null;
    },
  };
  const data: DataStore = {
    async loadRateCard() {
      return card;
    },
    async getMe(): Promise<MeResponse> {
      return {
        user: { id: ids.user, phone: "+233200000002", fullName, photoUrl: null, isOps: false },
        businesses: [{ id: ids.business, name: "Osu Short Lets", role: "owner" }],
        agencies: [],
        tasker: null,
      };
    },
    async updateMe(_user, body) {
      if (body.fullName !== undefined) fullName = body.fullName;
    },
    async createBusiness(_user, body) {
      return { id: ids.business, name: body.name, role: "owner" };
    },
    async getSite(_user, siteId) {
      return sites[siteId] ?? null;
    },
  };
  const memberOf = new Set([ids.business]);
  const siteRecords = new Map<string, Site>();
  const sitesStore: SitesStore = {
    async list(_user, businessId) {
      if (!memberOf.has(businessId)) return null;
      return [...siteRecords.values()].filter((x) => x.businessId === businessId);
    },
    async create(_user, businessId, body) {
      const site: Site = {
        id: `00000000-0000-4000-8000-${String(siteRecords.size + 1).padStart(12, "0")}`,
        businessId,
        name: body.name,
        addressText: body.addressText ?? null,
        landmark: body.landmark ?? null,
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,
        zone: body.zoneId ? { id: body.zoneId, code: "osu", name: "Osu" } : null,
        accessNotes: body.accessNotes ?? null,
        createdAt: NOW.toISOString(),
      };
      siteRecords.set(site.id, site);
      return site;
    },
    async update(_user, siteId, body) {
      const site = siteRecords.get(siteId);
      if (!site) return null;
      const next = { ...site, ...(body.name ? { name: body.name } : {}) };
      siteRecords.set(siteId, next);
      return next;
    },
  };

  const jobRecords = new Map<string, JobDetail & { ref_: JobRef }>();
  const jobLines = new Map<string, { rateItemId: string; quantity: number }[]>();
  const jobsStore: JobsStore = {
    async create(job) {
      const id = `88888888-8888-4888-8888-${String(jobRecords.size + 1).padStart(12, "0")}`;
      jobRecords.set(id, {
        id,
        ref: `WK-${String(jobRecords.size + 1).padStart(6, "0")}`,
        status: "quoted",
        source: "web",
        category: { code: job.priced.categoryCode, name: "Regular cleaning" },
        site: { id: job.siteId, name: "Unit 3" },
        scheduledStart: job.scheduledStart,
        scheduledEnd: null,
        total: { amount: job.priced.totalPesewas, currency: "GHS" },
        tasker: null,
        businessId: job.businessId,
        lines: [],
        customerNotes: job.customerNotes,
        quoteExpiresAt: job.quoteExpiresAt,
        events: [
          {
            fromStatus: null,
            toStatus: "quoted",
            actorKind: job.actorKind,
            reason: "booked",
            at: NOW.toISOString(),
          },
        ],
        arrivedAt: null,
        photos: [],
        rating: null,
        incidents: [],
        autoConfirmAt: null,
        ref_: {
          id,
          status: "quoted",
          customerUserId: job.customerUserId,
          businessId: job.businessId,
        },
      });
      jobLines.set(
        id,
        job.priced.lines.map((l) => ({ rateItemId: l.rateItemId, quantity: l.quantity })),
      );
      return id;
    },
    async list() {
      return {
        items: [...jobRecords.values()].map(({ ref_, lines, events, ...summary }) => summary),
        nextCursor: null,
      };
    },
    async get(_user, jobId) {
      const job = jobRecords.get(jobId);
      if (!job) return null;
      const { ref_, ...detail } = job;
      return { ...detail, status: ref_.status };
    },
    async getRef(_user, jobId) {
      return jobRecords.get(jobId)?.ref_ ?? null;
    },
    async isBusinessMember(_user, businessId) {
      return memberOf.has(businessId);
    },
    async cancel(jobId) {
      const job = jobRecords.get(jobId);
      if (job) job.ref_.status = "cancelled";
    },
  };

  const paymentRecords = new Map<string, PaymentRecord>();
  const byRef = (reference: string) =>
    [...paymentRecords.values()].find((p) => p.reference === reference) ?? null;
  const paymentsStore: PaymentsStore = {
    async getJobForPayment(_user, jobId) {
      const job = jobRecords.get(jobId);
      if (!job) return null;
      return {
        id: job.id,
        ref: job.ref,
        status: job.ref_.status,
        pricePesewas: job.total?.amount ?? null,
        quoteExpiresAt: job.quoteExpiresAt,
        siteId: job.site.id,
        businessId: job.businessId,
        customerUserId: job.ref_.customerUserId,
        categoryCode: job.category.code,
        scheduledStart: job.scheduledStart,
        lines: jobLines.get(jobId) ?? [],
      };
    },
    async extendQuote(jobId, expiresAt) {
      const job = jobRecords.get(jobId);
      if (job) job.quoteExpiresAt = expiresAt;
    },
    async findRecentPending(jobId, since) {
      return (
        [...paymentRecords.values()].find(
          (p) => p.jobId === jobId && p.status === "pending" && new Date(p.createdAt) >= since,
        ) ?? null
      );
    },
    async create(p) {
      const record: PaymentRecord = {
        id: `99999999-9999-4999-8999-${String(paymentRecords.size + 1).padStart(12, "0")}`,
        jobId: p.jobId,
        status: "pending",
        amount: { amount: p.amountPesewas, currency: "GHS" },
        nextAction: null,
        displayText: null,
        failureReason: null,
        paidAt: null,
        createdAt: NOW.toISOString(),
        reference: p.reference,
      };
      paymentRecords.set(record.id, record);
      return record;
    },
    async setNextStep(reference, step) {
      const p = byRef(reference);
      if (!p) throw new Error("no such payment");
      if (p.status === "pending") Object.assign(p, step);
      return p;
    },
    async get(_user, paymentId) {
      return paymentRecords.get(paymentId) ?? null;
    },
    async getByReference(reference) {
      return byRef(reference);
    },
    /** Mirrors public.apply_payment_result: final states stick; success pays a quoted job. */
    async applyResult(reference, r) {
      const p = byRef(reference);
      if (!p) throw new Error("no such payment");
      if (p.status !== "pending" || r.status === "pending") return p;
      p.status = r.status;
      p.nextAction = null;
      if (r.status === "succeeded") {
        p.paidAt = r.paidAt ?? NOW.toISOString();
        const job = p.jobId ? jobRecords.get(p.jobId) : undefined;
        if (job && job.ref_.status === "quoted" && r.amountPesewas === p.amount.amount) {
          job.ref_.status = "paid";
        }
      } else {
        p.failureReason = r.message;
      }
      return p;
    },
  };

  const deps: Deps = {
    auth,
    data,
    sites: sitesStore,
    jobs: jobsStore,
    payments: paymentsStore,
    lifecycle: fakeLifecycle(),
    demo: null,
    gateway: null,
    paymentEmailDomain: "customers.wokka.invalid",
    now: () => NOW,
    webOrigins: ["http://localhost:3000"],
    checkResponses: true,
    ...overrides,
  };
  return Object.assign(deps, {
    /** Test hook: put a stored job into another status. */
    setJobStatus(jobId: string, status: JobRef["status"], customerUserId?: string) {
      const job = jobRecords.get(jobId);
      if (!job) throw new Error("no such job");
      job.ref_.status = status;
      if (customerUserId) job.ref_.customerUserId = customerUserId;
    },
  });
}

export function testApp(overrides: Partial<Deps> = {}) {
  const deps = fakeDeps(overrides);
  const app = createApp(deps);
  const call = (
    method: string,
    path: string,
    body?: unknown,
    token: string | null = "good-token",
  ) =>
    app.request(path, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { app, call, deps };
}

/** The `error` object of an ApiError response. */
export async function errorOf(res: Response) {
  return ApiError.parse(await res.json()).error;
}

/** A scriptable payment provider. Set the `next*` results per test; calls are recorded. */
export function fakeGateway() {
  const state = {
    calls: [] as { method: string; args: unknown[] }[],
    nextCharge: {
      status: "pending",
      nextAction: "approve_on_phone",
      displayText: "Approve the prompt on your phone",
      message: null,
    } as ChargeResult,
    nextVerify: {
      status: "pending",
      amountPesewas: 0,
      currency: "GHS",
      feePesewas: null,
      paidAt: null,
      message: null,
      raw: {},
    } as VerifyResult,
    webhookValid: true,
  };
  const gateway: PaymentGateway = {
    async chargeMobileMoney(charge) {
      state.calls.push({ method: "charge", args: [charge] });
      return state.nextCharge;
    },
    async submitOtp(reference, otp) {
      state.calls.push({ method: "otp", args: [reference, otp] });
      return state.nextCharge;
    },
    async verify(reference) {
      state.calls.push({ method: "verify", args: [reference] });
      return state.nextVerify;
    },
    verifyWebhook() {
      return state.webhookValid;
    },
  };
  return Object.assign(state, { gateway });
}

/** Lifecycle steps aren't exercised in unit tests (integration tests cover them); calls fail loudly. */
function fakeLifecycle(): LifecycleStore {
  const no = async (): Promise<never> => {
    throw new Error("lifecycle store not faked in unit tests");
  };
  return {
    get: no,
    commissionRule: no,
    taskerAgency: no,
    assign: no,
    replaceNoShow: no,
    checkIn: no,
    complete: no,
    confirm: no,
    reportIssue: no,
  };
}
