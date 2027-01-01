import { describe, it, expect, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import type Stripe from "stripe";

// In-memory stand-ins for the two tables and the Stripe calls the plan code makes.
type Plan = {
  id: string;
  email: string;
  customerId: string | null;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  originOrderId: string;
  status: string;
  releasedAt: Date | null;
  cancelledAt: Date | null;
  nextRenewalAt: Date | null;
};
const store = {
  plans: [] as Plan[],
  orders: [{ id: "order_1", email: "a@example.com", customerId: null as string | null, planId: null as string | null }],
};
let seq = 0;

const match = (p: Plan, where: Record<string, any>) =>
  Object.entries(where).every(([k, v]) => {
    if (v && typeof v === "object" && "not" in v) return (p as any)[k] !== v.not;
    if (v && typeof v === "object" && "in" in v) return v.in.includes((p as any)[k]);
    return (p as any)[k] === v;
  });

vi.mock("@/lib/db", () => ({
  db: {
    order: {
      findUnique: async ({ where }: any) => store.orders.find((o) => o.id === where.id) ?? null,
      updateMany: async ({ where, data }: any) => {
        const o = store.orders.find((x) => x.id === where.id && x.planId === where.planId);
        if (!o) return { count: 0 };
        Object.assign(o, data);
        return { count: 1 };
      },
    },
    reorderPlan: {
      create: async ({ data }: any) => {
        if (store.plans.some((p) => p.originOrderId === data.originOrderId || p.stripeSubscriptionId === data.stripeSubscriptionId)) {
          throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "6.12.0" });
        }
        const plan: Plan = {
          id: `plan_${++seq}`, releasedAt: null, cancelledAt: null, nextRenewalAt: null, ...data,
        };
        store.plans.push(plan);
        return plan;
      },
      findUnique: async ({ where }: any) =>
        store.plans.find((p) => Object.entries(where).every(([k, v]) => (p as any)[k] === v)) ?? null,
      findMany: async ({ where }: any) => store.plans.filter((p) => match(p, where)),
      updateMany: async ({ where, data }: any) => {
        const hits = store.plans.filter((p) => match(p, where));
        for (const p of hits) {
          for (const [k, v] of Object.entries(data)) if (v !== undefined) (p as any)[k] = v;
        }
        return { count: hits.length };
      },
    },
  },
}));

const subscriptionsUpdate = vi.fn();
const invoicesRetrieve = vi.fn();
vi.mock("@/lib/stripe", () => ({
  stripe: {
    subscriptions: { update: (...a: unknown[]) => subscriptionsUpdate(...a) },
    invoices: { retrieve: (...a: unknown[]) => invoicesRetrieve(...a) },
  },
}));

const {
  ensurePlanForSession, releasePlansForOrder, paymentIntentForSession,
  planStateFromSubscription, syncPlanFromSubscription, cancelPlanForSubscription,
} = await import("@/lib/billing/plan");

const subSession = (over: Partial<Stripe.Checkout.Session> = {}) =>
  ({ id: "cs_1", mode: "subscription", subscription: "sub_1", customer: "cus_1", invoice: "in_1", payment_intent: null, ...over }) as Stripe.Checkout.Session;

beforeEach(() => {
  store.plans = [];
  store.orders = [{ id: "order_1", email: "a@example.com", customerId: null, planId: null }];
  subscriptionsUpdate.mockReset();
  subscriptionsUpdate.mockResolvedValue({});
  invoicesRetrieve.mockReset();
});

describe("paymentIntentForSession", () => {
  it("uses the session's own PaymentIntent for a one-time payment", async () => {
    expect(await paymentIntentForSession({ payment_intent: "pi_1" } as Stripe.Checkout.Session)).toBe("pi_1");
    expect(invoicesRetrieve).not.toHaveBeenCalled();
  });
  it("finds the PaymentIntent on the first invoice for a subscription session", async () => {
    invoicesRetrieve.mockResolvedValue({ payments: { data: [{ payment: { payment_intent: "pi_inv" } }] } });
    expect(await paymentIntentForSession(subSession())).toBe("pi_inv");
    expect(invoicesRetrieve).toHaveBeenCalledWith("in_1", { expand: ["payments"] });
  });
  it("returns null when there is nothing to find", async () => {
    expect(await paymentIntentForSession({ payment_intent: null, invoice: null } as Stripe.Checkout.Session)).toBeNull();
  });
});

describe("ensurePlanForSession", () => {
  it("ignores a session that is not a subscription", async () => {
    expect(await ensurePlanForSession("order_1", { mode: "payment" } as Stripe.Checkout.Session)).toBeNull();
    expect(store.plans).toHaveLength(0);
  });

  it("creates one held plan and pauses collection with an idempotency key", async () => {
    const r = await ensurePlanForSession("order_1", subSession());
    expect(r?.created).toBe(true);
    expect(store.plans).toHaveLength(1);
    expect(store.plans[0]).toMatchObject({ status: "held", stripeSubscriptionId: "sub_1", stripeCustomerId: "cus_1", email: "a@example.com" });
    expect(store.orders[0].planId).toBe(store.plans[0].id);
    expect(subscriptionsUpdate).toHaveBeenCalledWith(
      "sub_1",
      { pause_collection: { behavior: "void" } },
      { idempotencyKey: "plan-hold-sub_1" },
    );
  });

  it("a replayed event makes no second plan", async () => {
    await ensurePlanForSession("order_1", subSession());
    const again = await ensurePlanForSession("order_1", subSession());
    expect(again?.created).toBe(false);
    expect(store.plans).toHaveLength(1);
  });

  it("stops pausing once the plan has been released", async () => {
    await ensurePlanForSession("order_1", subSession());
    store.plans[0].status = "active";
    store.plans[0].releasedAt = new Date();
    subscriptionsUpdate.mockClear();
    await ensurePlanForSession("order_1", subSession());
    expect(subscriptionsUpdate).not.toHaveBeenCalled();
  });

  it("throws when Stripe sent no subscription (so the webhook is redelivered)", async () => {
    await expect(ensurePlanForSession("order_1", subSession({ subscription: null }))).rejects.toThrow(/no subscription/);
  });

  it("keeps the plan if the hold fails, and surfaces the error", async () => {
    subscriptionsUpdate.mockRejectedValueOnce(new Error("stripe 500"));
    await expect(ensurePlanForSession("order_1", subSession())).rejects.toThrow("stripe 500");
    expect(store.plans).toHaveLength(1);
    // The next settle finds the plan still held and tries the hold again.
    subscriptionsUpdate.mockResolvedValue({});
    const retry = await ensurePlanForSession("order_1", subSession());
    expect(retry?.created).toBe(false);
    expect(subscriptionsUpdate).toHaveBeenCalledTimes(2);
  });
});

describe("releasePlansForOrder", () => {
  const shipped = new Date("2027-01-10T12:00:00Z");

  it("sets the first renewal to exactly 90 days after dispatch and activates the plan", async () => {
    await ensurePlanForSession("order_1", subSession());
    subscriptionsUpdate.mockClear();
    const out = await releasePlansForOrder("order_1", shipped);
    const trialEnd = Math.floor(new Date("2027-04-10T12:00:00Z").getTime() / 1000);
    expect(out).toEqual([{ planId: store.plans[0].id, released: true }]);
    expect(subscriptionsUpdate).toHaveBeenCalledWith(
      "sub_1",
      { pause_collection: "", trial_end: trialEnd, proration_behavior: "none" },
      { idempotencyKey: `plan-release-${store.plans[0].id}-${trialEnd}` },
    );
    expect(store.plans[0].status).toBe("active");
    expect(store.plans[0].nextRenewalAt?.toISOString()).toBe("2027-04-10T12:00:00.000Z");
  });

  it("a second shipment event releases nothing (no double release)", async () => {
    await ensurePlanForSession("order_1", subSession());
    await releasePlansForOrder("order_1", shipped);
    subscriptionsUpdate.mockClear();
    expect(await releasePlansForOrder("order_1", shipped)).toEqual([]);
    expect(subscriptionsUpdate).not.toHaveBeenCalled();
  });

  it("leaves the plan held, logs an alert and does not throw when Stripe fails", async () => {
    await ensurePlanForSession("order_1", subSession());
    subscriptionsUpdate.mockRejectedValueOnce(new Error("stripe down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await releasePlansForOrder("order_1", shipped);
    expect(out[0]).toMatchObject({ released: false, error: "stripe down" });
    expect(store.plans[0].status).toBe("held");
    expect(spy.mock.calls.flat().join(" ")).toContain("[alert] plan.release_failed");
    spy.mockRestore();
    // Retry (from /admin/plans) works.
    const retry = await releasePlansForOrder("order_1", shipped);
    expect(retry[0].released).toBe(true);
  });

  it("only touches the plan of the order that shipped", async () => {
    await ensurePlanForSession("order_1", subSession());
    expect(await releasePlansForOrder("order_other", shipped)).toEqual([]);
    expect(store.plans[0].status).toBe("held");
  });
});

describe("planStateFromSubscription", () => {
  const sub = (status: string, pause = false) =>
    ({ status, pause_collection: pause ? { behavior: "void" } : null }) as unknown as Stripe.Subscription;
  const released = { status: "active", releasedAt: new Date() };

  it.each([
    ["canceled", false, released, "cancelled"],
    ["past_due", false, released, "past_due"],
    ["unpaid", false, released, "past_due"],
    ["active", true, released, "paused"],
    ["active", false, released, "active"],
    ["trialing", false, released, "active"],
    // Not released yet: the pause is ours (the hold), not a customer pause.
    ["active", true, { status: "held", releasedAt: null }, "held"],
    ["trialing", false, { status: "cancelled", releasedAt: new Date() }, "cancelled"],
  ])("%s (paused=%s) with %j -> %s", (status, pause, current, expected) => {
    expect(planStateFromSubscription(sub(status as string, pause as boolean), current as any)).toBe(expected);
  });
});

describe("sync and cancel", () => {
  it("cancelPlanForSubscription cancels once and then reports nothing to do", async () => {
    await ensurePlanForSession("order_1", subSession());
    expect(await cancelPlanForSubscription("sub_1")).toBe(true);
    expect(store.plans[0].status).toBe("cancelled");
    expect(await cancelPlanForSubscription("sub_1")).toBe(false);
  });

  it("an update arriving after cancellation cannot revive the plan", async () => {
    await ensurePlanForSession("order_1", subSession());
    await cancelPlanForSubscription("sub_1");
    await syncPlanFromSubscription({
      id: "sub_1", status: "active", pause_collection: null, items: { data: [{ current_period_end: 1900000000 }] },
    } as unknown as Stripe.Subscription);
    expect(store.plans[0].status).toBe("cancelled");
  });

  it("syncs the next renewal date for a live released plan", async () => {
    await ensurePlanForSession("order_1", subSession());
    store.plans[0].status = "active";
    store.plans[0].releasedAt = new Date();
    await syncPlanFromSubscription({
      id: "sub_1", status: "active", pause_collection: null, items: { data: [{ current_period_end: 1900000000 }] },
    } as unknown as Stripe.Subscription);
    expect(store.plans[0].nextRenewalAt?.getTime()).toBe(1900000000 * 1000);
  });

  it("ignores a subscription that has no plan", async () => {
    await expect(
      syncPlanFromSubscription({ id: "sub_x", status: "active", pause_collection: null, items: { data: [] } } as unknown as Stripe.Subscription),
    ).resolves.toBeUndefined();
  });
});
