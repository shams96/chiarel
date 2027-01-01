import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

process.env.ADMIN_SESSION_SECRET = "unit-test-secret-unit-test-secret";

type U = { id: string; email: string; role: "ADMIN" | "MEMBER" | "VIEWER"; passwordHash: string };
const store = {
  users: [] as U[], sessions: [] as any[], nextId: 1,
  plans: [] as any[], audit: [] as any[],
};

vi.mock("@/lib/rate-limit", () => ({ isRateLimited: () => false, clientIp: () => "9.9.9.9" }));
const release = vi.fn();
vi.mock("@/lib/billing/plan", () => ({ releasePlansForOrder: (...a: unknown[]) => release(...a) }));
vi.mock("@/lib/db", () => {
  const db: any = {
    session: {
      create: async ({ data }: any) => { const s = { id: `s${store.nextId++}`, ...data }; store.sessions.push(s); return s; },
      findUnique: async ({ where }: any) => {
        const s = store.sessions.find((x) => x.id === where.id);
        return s ? { ...s, user: store.users.find((u) => u.id === s.userId) } : null;
      },
      delete: async () => undefined,
    },
    user: { findUnique: async () => null },
    auditLog: { create: async ({ data }: any) => { store.audit.push(data); return data; } },
    reorderPlan: {
      findMany: async ({ where }: any) => store.plans.filter((p) => !where?.status || p.status === where.status),
      findUnique: async ({ where }: any) => store.plans.find((p) => p.id === where.id) ?? null,
      groupBy: async () => {
        const by: Record<string, number> = {};
        store.plans.forEach((p) => (by[p.status] = (by[p.status] ?? 0) + 1));
        return Object.entries(by).map(([status, n]) => ({ status, _count: { _all: n } }));
      },
    },
  };
  return { db };
});

const auth = await import("@/lib/auth");
const listRoute = await import("@/app/api/admin/plans/route");
const releaseRoute = await import("@/app/api/admin/plans/[id]/release/route");
const { presentPlan } = await import("@/lib/admin-plans");

const addUser = (id: string, role: U["role"]) => store.users.push({ id, email: `${id}@x.com`, role, passwordHash: "x" });
const cookie = async (u: string | null): Promise<Record<string, string>> =>
  u ? { cookie: `chiarel_admin_session=${await auth.createSession(u)}` } : {};
const list = async (u: string | null, qs = "") =>
  listRoute.GET(new NextRequest(`http://localhost/api/admin/plans${qs}`, { headers: await cookie(u) }));
const doRelease = async (u: string | null, id: string) =>
  releaseRoute.POST(
    new NextRequest(`http://localhost/api/admin/plans/${id}/release`, { method: "POST", headers: await cookie(u) }),
    { params: Promise.resolve({ id }) },
  );

const plan = (over: Record<string, unknown> = {}) => ({
  id: "plan_aaaaaaaa", email: "a@example.com", status: "held", stripeSubscriptionId: "sub_1",
  nextRenewalAt: null, releasedAt: null, cancelledAt: null, createdAt: new Date("2027-01-01"),
  originOrder: { id: "order_bbbbbbbb", fulfilmentStatus: "shipped", shippedAt: new Date("2027-01-10") },
  ...over,
});

beforeEach(() => {
  store.users = []; store.sessions = []; store.plans = []; store.audit = [];
  release.mockReset();
  addUser("a", "ADMIN"); addUser("m", "MEMBER"); addUser("v", "VIEWER");
});

describe("presentPlan", () => {
  it("flags a held plan whose first order already shipped", () => {
    expect(presentPlan(plan() as any).needsRelease).toBe(true);
    expect(presentPlan(plan({ originOrder: { id: "o", fulfilmentStatus: "packed", shippedAt: null } }) as any).needsRelease).toBe(false);
    expect(presentPlan(plan({ status: "active" }) as any).needsRelease).toBe(false);
  });
});

describe("GET /api/admin/plans", () => {
  it("is closed to visitors and viewers, open to admin and member", async () => {
    expect((await list(null)).status).toBe(401);
    expect((await list("v")).status).toBe(403);
    expect((await list("m")).status).toBe(200);
    expect((await list("a")).status).toBe(200);
  });

  it("lists plans with a count per state and the release flag", async () => {
    store.plans = [plan(), plan({ id: "plan_2", status: "active" })];
    const body = await (await list("m")).json();
    expect(body.summary).toMatchObject({ held: 1, active: 1, past_due: 0 });
    expect(body.plans).toHaveLength(2);
    expect(body.plans[0].needsRelease).toBe(true);
  });
});

describe("POST /api/admin/plans/[id]/release", () => {
  it("is closed to visitors and viewers", async () => {
    store.plans = [plan()];
    expect((await doRelease(null, "plan_aaaaaaaa")).status).toBe(401);
    expect((await doRelease("v", "plan_aaaaaaaa")).status).toBe(403);
    expect(release).not.toHaveBeenCalled();
  });

  it("releases a held plan with the original shipment time, and audits it", async () => {
    store.plans = [plan()];
    release.mockResolvedValue([{ planId: "plan_aaaaaaaa", released: true }]);
    const res = await doRelease("m", "plan_aaaaaaaa");
    expect(res.status).toBe(200);
    expect(release).toHaveBeenCalledWith("order_bbbbbbbb", new Date("2027-01-10"));
    expect(store.audit[0]).toMatchObject({ action: "plan.release", entityType: "ReorderPlan", entityId: "plan_aaaaaaaa" });
  });

  it("refuses a plan that is not held, or whose order has not shipped", async () => {
    store.plans = [plan({ status: "active" })];
    expect((await doRelease("m", "plan_aaaaaaaa")).status).toBe(409);
    store.plans = [plan({ originOrder: { id: "o", fulfilmentStatus: "packed", shippedAt: null } })];
    expect((await doRelease("m", "plan_aaaaaaaa")).status).toBe(409);
    expect((await doRelease("m", "nope")).status).toBe(404);
    expect(release).not.toHaveBeenCalled();
  });

  it("reports a Stripe failure as 502 and writes no audit entry", async () => {
    store.plans = [plan()];
    release.mockResolvedValue([{ planId: "plan_aaaaaaaa", released: false, error: "stripe down" }]);
    const res = await doRelease("m", "plan_aaaaaaaa");
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("stripe down");
    expect(store.audit).toHaveLength(0);
  });
});
