import { describe, it, expect, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import type Stripe from "stripe";

type Item = { productSlug: string; mode: string; qty: number; unitPrice: number };
type Plan = {
  id: string; email: string; customerId: string | null; stripeSubscriptionId: string; status: string;
  nextRenewalAt: Date | null; lastReminderAt: Date | null;
  originOrder: {
    id: string; email: string; firstName: string; lastName: string; address: string; city: string;
    country: string; state: string | null; zip: string | null; termsAcceptedAt: Date | null; termsVersion: string | null;
    items: Item[];
  };
};
const store = { plans: [] as Plan[], orders: [] as any[] };

const match = (p: any, where: Record<string, any>): boolean =>
  Object.entries(where).every(([k, v]) => {
    if (k === "OR") return v.some((c: any) => match(p, c));
    if (v && typeof v === "object" && "not" in v) return p[k] !== v.not;
    if (v && typeof v === "object" && "in" in v) return v.in.includes(p[k]);
    if (v && typeof v === "object" && "lt" in v) return p[k] !== null && p[k] < v.lt;
    return p[k] === v;
  });

vi.mock("@/lib/db", () => ({
  db: {
    order: {
      create: async ({ data }: any) => {
        if (store.orders.some((o) => o.renewalInvoiceId === data.renewalInvoiceId)) {
          throw new Prisma.PrismaClientKnownRequestError("Unique", { code: "P2002", clientVersion: "6.12.0" });
        }
        const row = { id: `order_r${store.orders.length + 1}`, ...data, items: data.items.create };
        store.orders.push(row);
        return { id: row.id };
      },
    },
    reorderPlan: {
      findUnique: async ({ where }: any) => store.plans.find((p) => p.stripeSubscriptionId === where.stripeSubscriptionId) ?? null,
      updateMany: async ({ where, data }: any) => {
        const hits = store.plans.filter((p) => match(p, where));
        hits.forEach((p) => Object.assign(p, data));
        return { count: hits.length };
      },
    },
  },
}));

const paymentIntentForInvoice = vi.fn();
const syncPlan = vi.fn();
const cancelPlan = vi.fn();
vi.mock("@/lib/billing/plan", () => ({
  paymentIntentForInvoice: (...a: unknown[]) => paymentIntentForInvoice(...a),
  syncPlanFromSubscription: (...a: unknown[]) => syncPlan(...a),
  cancelPlanForSubscription: (...a: unknown[]) => cancelPlan(...a),
}));
const sendConfirmation = vi.fn();
vi.mock("@/lib/order-email", () => ({ sendOrderConfirmation: (...a: unknown[]) => sendConfirmation(...a) }));
const sendPlanEmail = vi.fn();
vi.mock("@/lib/billing/emails", () => ({ sendPlanEmail: (...a: unknown[]) => sendPlanEmail(...a) }));

const { createRenewalOrder, reconcileRenewal } = await import("@/lib/billing/renewal");
const { handleBillingEvent, isBillingEvent } = await import("@/lib/billing/webhook");

const plan = (over: Partial<Plan> = {}): Plan => ({
  id: "plan_1", email: "a@example.com", customerId: "c1", stripeSubscriptionId: "sub_1", status: "active",
  nextRenewalAt: null, lastReminderAt: null,
  originOrder: {
    id: "order_1", email: "a@example.com", firstName: "Ada", lastName: "Lovelace", address: "1 Main St",
    city: "Austin", country: "US", state: "TX", zip: "78701",
    termsAcceptedAt: new Date("2027-01-01"), termsVersion: "December 29, 2026",
    items: [
      { productSlug: "chiarel-essence", mode: "subscription", qty: 1, unitPrice: 453 },
      { productSlug: "terra-radiance-creme", mode: "oneTime", qty: 1, unitPrice: 158 },
    ],
  },
  ...over,
});

const invoice = (over: Record<string, unknown> = {}) =>
  ({
    id: "in_1", billing_reason: "subscription_cycle", amount_paid: 45300, currency: "usd", total_taxes: [],
    parent: { subscription_details: { subscription: "sub_1" } },
    lines: { data: [{ period: { end: 1_800_000_000 } }] },
    customer_address: null, attempt_count: 1, amount_due: 45300, next_payment_attempt: 1_790_000_000, period_end: 1_790_000_000,
    ...over,
  }) as unknown as Stripe.Invoice;

const ev = (type: string, object: unknown) => ({ id: "evt_1", type, data: { object } }) as unknown as Stripe.Event;

beforeEach(() => {
  store.plans = [plan()];
  store.orders = [];
  paymentIntentForInvoice.mockReset().mockResolvedValue("pi_renewal");
  syncPlan.mockReset();
  cancelPlan.mockReset();
  sendConfirmation.mockReset().mockResolvedValue(undefined);
  sendPlanEmail.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("createRenewalOrder", () => {
  it("ignores the first invoice and the $0 release invoice", async () => {
    for (const reason of ["subscription_create", "subscription_update", "manual"]) {
      expect(await createRenewalOrder(invoice({ billing_reason: reason }))).toEqual({ created: false, reason: "not_a_renewal" });
    }
    expect(store.orders).toHaveLength(0);
  });

  it("creates one paid order at the locked price, from the reorder lines only", async () => {
    const r = await createRenewalOrder(invoice({ amount_paid: 49000, total_taxes: [{ amount: 3700 }] }));
    expect(r).toMatchObject({ created: true });
    expect(store.orders).toHaveLength(1);
    expect(store.orders[0]).toMatchObject({
      status: "paid", isRenewal: true, planId: "plan_1", customerId: "c1", renewalInvoiceId: "in_1",
      subtotal: 453, total: 453, shipping: 0, savings: 0,
      amountPaidCents: 49000, taxCents: 3700, stripePaymentIntentId: "pi_renewal",
      termsVersion: "December 29, 2026", email: "a@example.com", address: "1 Main St",
    });
    // The one-time line from the first order is not renewed.
    expect(store.orders[0].items).toEqual([{ productSlug: "chiarel-essence", mode: "subscription", qty: 1, unitPrice: 453 }]);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("the same invoice delivered twice creates one order", async () => {
    expect((await createRenewalOrder(invoice())).created).toBe(true);
    expect(await createRenewalOrder(invoice())).toEqual({ created: false, reason: "duplicate" });
    expect(store.orders).toHaveLength(1);
  });

  it("uses the address Stripe holds now when the customer changed it", async () => {
    await createRenewalOrder(invoice({ customer_address: { line1: "9 New Rd", city: "Seattle", state: "WA", postal_code: "98101", country: "US" } }));
    expect(store.orders[0]).toMatchObject({ address: "9 New Rd", city: "Seattle", state: "WA", zip: "98101" });
  });

  it("logs an alert, but still creates the order, when the charge differs from the locked price", async () => {
    await createRenewalOrder(invoice({ amount_paid: 40000 }));
    expect(store.orders).toHaveLength(1);
    expect(String((console.error as any).mock.calls[0][0])).toContain("[alert] renewal.amount_mismatch");
  });

  it("an unknown subscription makes no order and raises an alert", async () => {
    store.plans = [];
    expect(await createRenewalOrder(invoice())).toEqual({ created: false, reason: "no_plan" });
    expect(String((console.error as any).mock.calls[0][0])).toContain("[alert] renewal.no_plan");
  });

  it("a paid renewal clears past_due and sets the next renewal date", async () => {
    store.plans[0].status = "past_due";
    await createRenewalOrder(invoice());
    expect(store.plans[0].status).toBe("active");
    expect(store.plans[0].nextRenewalAt?.getTime()).toBe(1_800_000_000 * 1000);
  });

  it("reconcileRenewal is silent when amount less tax equals the locked total", () => {
    expect(reconcileRenewal("o", 453, 49000, 3700)).toBeNull();
    expect(reconcileRenewal("o", 453, 49000, 0)).toContain("locked renewal total");
  });
});

describe("handleBillingEvent", () => {
  it("knows exactly which events it owns", () => {
    expect(isBillingEvent("invoice.paid")).toBe(true);
    expect(isBillingEvent("checkout.session.completed")).toBe(false);
    expect(isBillingEvent("charge.refunded")).toBe(false);
  });

  it("invoice.paid replayed: one order, one email", async () => {
    await handleBillingEvent(ev("invoice.paid", invoice()));
    await handleBillingEvent(ev("invoice.paid", invoice()));
    expect(store.orders).toHaveLength(1);
    expect(sendConfirmation).toHaveBeenCalledTimes(1);
    expect(sendConfirmation).toHaveBeenCalledWith("order_r1");
  });

  it("a mail failure does not fail the webhook", async () => {
    sendConfirmation.mockRejectedValueOnce(new Error("smtp down"));
    await expect(handleBillingEvent(ev("invoice.paid", invoice()))).resolves.toBeUndefined();
    expect(store.orders).toHaveLength(1);
  });

  it("a database failure surfaces so Stripe redelivers", async () => {
    store.plans = [plan()];
    (store.plans as any).find = () => { throw new Error("db down"); };
    await expect(handleBillingEvent(ev("invoice.paid", invoice()))).rejects.toThrow("db down");
  });

  it("payment failed: past_due, no order, one email on the first attempt only", async () => {
    await handleBillingEvent(ev("invoice.payment_failed", invoice({ attempt_count: 1 })));
    expect(store.plans[0].status).toBe("past_due");
    expect(store.orders).toHaveLength(0);
    expect(sendPlanEmail).toHaveBeenCalledTimes(1);
    expect(sendPlanEmail).toHaveBeenCalledWith("a@example.com", "payment_failed", {});
    await handleBillingEvent(ev("invoice.payment_failed", invoice({ attempt_count: 2 })));
    expect(sendPlanEmail).toHaveBeenCalledTimes(1);
  });

  it("payment failed does not touch a held or cancelled plan, or a non-renewal invoice", async () => {
    for (const status of ["held", "cancelled"]) {
      store.plans[0].status = status;
      await handleBillingEvent(ev("invoice.payment_failed", invoice()));
      expect(store.plans[0].status).toBe(status);
    }
    store.plans[0].status = "active";
    await handleBillingEvent(ev("invoice.payment_failed", invoice({ billing_reason: "subscription_create" })));
    expect(store.plans[0].status).toBe("active");
    expect(sendPlanEmail).not.toHaveBeenCalled();
  });

  it("reminder is sent once per cycle, with date and amount", async () => {
    await handleBillingEvent(ev("invoice.upcoming", invoice()));
    await handleBillingEvent(ev("invoice.upcoming", invoice()));
    expect(sendPlanEmail).toHaveBeenCalledTimes(1);
    expect(sendPlanEmail).toHaveBeenCalledWith("a@example.com", "reminder", {
      renewsAt: new Date(1_790_000_000 * 1000), amountCents: 45300,
    });
  });

  it("reminder is sent again once the next cycle comes round, and never for a held plan", async () => {
    store.plans[0].lastReminderAt = new Date(Date.now() - 80 * 24 * 60 * 60 * 1000);
    await handleBillingEvent(ev("invoice.upcoming", invoice()));
    expect(sendPlanEmail).toHaveBeenCalledTimes(1);
    sendPlanEmail.mockClear();
    store.plans[0].status = "held";
    store.plans[0].lastReminderAt = null;
    await handleBillingEvent(ev("invoice.upcoming", invoice()));
    expect(sendPlanEmail).not.toHaveBeenCalled();
  });

  it("subscription updated is synced", async () => {
    const sub = { id: "sub_1", status: "active" };
    await handleBillingEvent(ev("customer.subscription.updated", sub));
    expect(syncPlan).toHaveBeenCalledWith(sub);
  });

  it("subscription deleted: one cancellation email, none on a replay", async () => {
    cancelPlan.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await handleBillingEvent(ev("customer.subscription.deleted", { id: "sub_1" }));
    await handleBillingEvent(ev("customer.subscription.deleted", { id: "sub_1" }));
    expect(sendPlanEmail).toHaveBeenCalledTimes(1);
    expect(sendPlanEmail).toHaveBeenCalledWith("a@example.com", "cancelled", {});
  });
});
