import "server-only";
import { randomUUID } from "node:crypto";
import type {
  CreateScheduleBody,
  InvoiceDetail,
  InvoiceStatus,
  JobStatus,
  ListInvoicesResponse,
  ListMembersResponse,
  ListSchedulesResponse,
  Member,
  RouteName,
  Schedule,
  ScheduleRule,
  UpdateScheduleBody,
} from "@wokka/contracts";
import { ApiFailure, type api as apiFn } from "./api.server";

/**
 * Answers for routes that are in @wokka/contracts but not built in apps/api yet (`live: false`):
 * Team, Schedules and Invoices. They follow the contracts exactly, so the pages don't change when
 * the backend switches them on. Team and Schedules live in this server's memory and reset when it
 * restarts; Invoices are worked out from the business's real paid jobs.
 */

type Api = typeof apiFn;
type Args = { params?: Record<string, string>; query?: unknown; body?: unknown };

const g = globalThis as unknown as {
  __wokkaMocks?: { members: Map<string, Member[]>; schedules: Map<string, Schedule[]> };
};
if (!g.__wokkaMocks) g.__wokkaMocks = { members: new Map(), schedules: new Map() };
const store = g.__wokkaMocks;

const BILLED: JobStatus[] = [
  "paid",
  "assigned",
  "in_progress",
  "completed",
  "confirmed",
  "paid_out",
  "disputed",
];
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
const today = () => new Date().toISOString().slice(0, 10);

/** Invoice ids carry their month so getInvoice can rebuild them: 00000000-0000-4000-8000-00YYYYMM0000. */
const invoiceId = (month: string) => `00000000-0000-4000-8000-00${month.replace("-", "")}0000`;
const monthOf = (id: string) => {
  const m = /^00000000-0000-4000-8000-00(\d{4})(\d{2})0000$/.exec(id);
  return m ? `${m[1]}-${m[2]}` : null;
};

export async function mockRoute(
  name: RouteName,
  input: Args,
  token: string | undefined,
  api: Api,
): Promise<unknown> {
  const p = input.params ?? {};
  const me = async () => api("me", {}, token);
  const role = async (businessId: string) => {
    const m = await me();
    const b = m.businesses.find((x) => x.id === businessId);
    if (!b) throw new ApiFailure(404, "not_found", "We couldn't find that business.");
    return { me: m, role: b.role };
  };

  switch (name) {
    /* ───────── Team ───────── */
    case "listMembers": {
      const { me: m } = await role(p.businessId as string);
      return { items: members(p.businessId as string, m.user) } satisfies ListMembersResponse;
    }
    case "inviteMember": {
      const { role: mine } = await role(p.businessId as string);
      const body = input.body as { phone: string; role: "admin" | "member" };
      if (mine === "member")
        throw new ApiFailure(403, "forbidden", "Only owners and admins can invite people.");
      if (body.role === "admin" && mine !== "owner")
        throw new ApiFailure(403, "forbidden", "Only owners can add admins.");
      const list = store.members.get(p.businessId as string) ?? [];
      if (list.some((x) => x.phone === body.phone))
        throw new ApiFailure(422, "already_member", "That number is already on your team.");
      list.push({
        id: randomUUID(),
        userId: null,
        name: null,
        phone: body.phone,
        role: body.role,
        status: "invited",
        invitedAt: new Date().toISOString(),
        joinedAt: null,
      });
      store.members.set(p.businessId as string, list);
      return { items: list } satisfies ListMembersResponse;
    }
    case "updateMember":
    case "removeMember": {
      const { role: mine } = await role(p.businessId as string);
      const list = store.members.get(p.businessId as string) ?? [];
      const target = list.find((x) => x.id === p.memberId);
      if (!target)
        throw new ApiFailure(404, "not_found", "That person isn't on your team any more.");
      if (mine === "member")
        throw new ApiFailure(403, "forbidden", "Only owners and admins can change the team.");
      const next = name === "updateMember" ? (input.body as { role: Member["role"] }).role : null;
      if (mine !== "owner" && (target.role !== "member" || (next && next !== "member")))
        throw new ApiFailure(403, "forbidden", "Only owners can change admins and owners.");
      const owners = list.filter((x) => x.role === "owner").length;
      if (target.role === "owner" && owners === 1 && (name === "removeMember" || next !== "owner"))
        throw new ApiFailure(
          422,
          "last_owner",
          "A business needs at least one owner. Make someone else an owner first.",
        );
      if (name === "removeMember")
        store.members.set(
          p.businessId as string,
          list.filter((x) => x.id !== target.id),
        );
      else if (next) target.role = next;
      return {
        items: store.members.get(p.businessId as string) ?? [],
      } satisfies ListMembersResponse;
    }

    /* ───────── Schedules ───────── */
    case "listSchedules": {
      await role(p.businessId as string);
      return {
        items: store.schedules.get(p.businessId as string) ?? [],
      } satisfies ListSchedulesResponse;
    }
    case "createSchedule": {
      const businessId = p.businessId as string;
      await role(businessId);
      const body = input.body as CreateScheduleBody;
      const [sites, catalogue] = await Promise.all([
        api("listSites", { params: { businessId } }, token),
        api("catalogue", {}),
      ]);
      const site = sites.items.find((s) => s.id === body.siteId);
      if (!site?.zone)
        throw new ApiFailure(422, "site_not_bookable", "That site can't be booked yet.");
      const cat = catalogue.categories.find((c) => c.code === body.categoryCode);
      if (!cat) throw new ApiFailure(422, "category_unavailable", "That service isn't available.");
      const firstVisit = nextVisit(body.rule, body.startsOn);
      const quote = await api(
        "quote",
        {
          body: {
            categoryCode: cat.code,
            siteId: site.id,
            scheduledStart: firstVisit ?? `${body.startsOn}T${body.rule.time}:00+00:00`,
            items: body.items,
          },
        },
        token,
      );
      const s: Schedule = {
        id: randomUUID(),
        businessId,
        site: { id: site.id, name: site.name },
        category: { code: cat.code, name: cat.name },
        items: body.items,
        rule: body.rule,
        startsOn: body.startsOn,
        endsOn: body.endsOn ?? null,
        status: "active",
        paymentMode: body.paymentMode ?? "per_visit",
        nextVisitAt: firstVisit,
        pricePerVisit: quote.total,
        createdAt: new Date().toISOString(),
      };
      store.schedules.set(businessId, [...(store.schedules.get(businessId) ?? []), s]);
      return s;
    }
    case "updateSchedule":
    case "endSchedule": {
      for (const [businessId, list] of store.schedules) {
        const s = list.find((x) => x.id === p.scheduleId);
        if (!s) continue;
        await role(businessId);
        if (name === "endSchedule") s.status = "ended";
        else {
          const b = input.body as UpdateScheduleBody;
          if (b.items) s.items = b.items;
          if (b.rule) s.rule = b.rule;
          if (b.status) s.status = b.status;
          if (b.endsOn !== undefined) s.endsOn = b.endsOn;
        }
        s.nextVisitAt = s.status === "active" ? nextVisit(s.rule, s.startsOn) : null;
        return s;
      }
      throw new ApiFailure(404, "not_found", "We couldn't find that schedule.");
    }

    /* ───────── Invoices (derived from real paid jobs) ───────── */
    case "listInvoices": {
      const businessId = p.businessId as string;
      const months = await invoiceMonths(api, token, businessId);
      return { items: months.map(({ detail }) => summary(detail)) } satisfies ListInvoicesResponse;
    }
    case "getInvoice": {
      const month = monthOf(p.invoiceId as string);
      if (!month) throw new ApiFailure(404, "not_found", "We couldn't find that invoice.");
      const m = await me();
      for (const b of m.businesses) {
        const found = (await invoiceMonths(api, token, b.id)).find((x) => x.month === month);
        if (found) return found.detail;
      }
      throw new ApiFailure(404, "not_found", "We couldn't find that invoice.");
    }
  }
  throw new ApiFailure(501, "not_built", `${name} isn't available yet.`);
}

function members(
  businessId: string,
  user: { id: string; fullName: string | null; phone: string | null },
) {
  if (!store.members.has(businessId)) {
    store.members.set(businessId, [
      {
        id: randomUUID(),
        userId: user.id,
        name: user.fullName,
        phone: user.phone ?? "+233200000000",
        role: "owner",
        status: "active",
        invitedAt: daysAgo(30),
        joinedAt: daysAgo(30),
      },
      {
        id: randomUUID(),
        userId: randomUUID(),
        name: "Efua Owusu",
        phone: "+233244118203",
        role: "admin",
        status: "active",
        invitedAt: daysAgo(21),
        joinedAt: daysAgo(20),
      },
      {
        id: randomUUID(),
        userId: null,
        name: null,
        phone: "+233205530917",
        role: "member",
        status: "invited",
        invitedAt: daysAgo(2),
        joinedAt: null,
      },
    ]);
  }
  return store.members.get(businessId) as Member[];
}

/** The next visit a schedule will create, as an ISO timestamp in Accra (UTC+0). */
function nextVisit(rule: ScheduleRule, startsOn: string): string | null {
  if (rule.kind !== "weekly") return null;
  const from = startsOn > today() ? startsOn : today();
  const nowTime = new Date().toISOString().slice(11, 16);
  for (let i = 0; i < 14; i++) {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    if (!rule.days.includes(d.getUTCDay())) continue;
    if (iso === today() && rule.time <= nowTime) continue;
    return `${iso}T${rule.time}:00.000Z`;
  }
  return null;
}

async function invoiceMonths(api: Api, token: string | undefined, businessId: string) {
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)).toISOString();
  const [jobs, me] = await Promise.all([
    api(
      "listJobs",
      { query: { businessId, status: BILLED, from: since, order: "desc", limit: 100 } },
      token,
    ),
    api("me", {}, token),
  ]);
  const businessName = me.businesses.find((b) => b.id === businessId)?.name ?? "";
  const byMonth = new Map<string, typeof jobs.items>();
  for (const j of jobs.items) {
    const k = j.scheduledStart.slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) ?? []), j]);
  }
  const thisMonth = now.toISOString().slice(0, 7);
  return [...byMonth.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, list]) => {
      const [y, m] = month.split("-").map(Number) as [number, number];
      const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      const status: InvoiceStatus = month === thisMonth ? "open" : "paid";
      const detail: InvoiceDetail = {
        id: invoiceId(month),
        number: `WK-${month.replace("-", "")}-${businessId.slice(0, 4).toUpperCase()}`,
        periodStart: `${month}-01`,
        periodEnd: end,
        status,
        total: { amount: list.reduce((s, j) => s + (j.total?.amount ?? 0), 0), currency: "GHS" },
        jobCount: list.length,
        issuedAt: status === "open" ? null : `${end}T23:59:00.000Z`,
        dueAt: null,
        paidAt: status === "paid" ? `${end}T23:59:00.000Z` : null,
        pdfUrl: null,
        businessName,
        lines: list.map((j) => ({
          jobId: j.id,
          ref: j.ref,
          date: j.scheduledStart,
          site: j.site,
          category: j.category,
          total: j.total ?? { amount: 0, currency: "GHS" },
        })),
      };
      return { month, detail };
    });
}

const summary = ({ businessName: _b, lines: _l, ...rest }: InvoiceDetail) => rest;
