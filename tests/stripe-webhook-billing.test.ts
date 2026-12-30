import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/db", () => ({ db: { order: { updateMany: vi.fn(), findUnique: vi.fn() } } }));
vi.mock("@/lib/order-payment", () => ({ settleCheckoutSession: vi.fn() }));
const handle = vi.fn();
vi.mock("@/lib/billing/webhook", async (orig) => ({
  ...(await orig<typeof import("@/lib/billing/webhook")>()),
  handleBillingEvent: (...a: unknown[]) => handle(...a),
}));

const SECRET = "whsec_test_secret";
process.env.STRIPE_SECRET_KEY = "sk_test_unit";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
const { POST } = await import("@/app/api/webhooks/stripe/route");
const { stripe } = await import("@/lib/stripe");
const { settleCheckoutSession } = await import("@/lib/order-payment");

const signed = (event: object) => {
  const payload = JSON.stringify(event);
  return new NextRequest("http://localhost/api/webhooks/stripe", {
    method: "POST",
    body: payload,
    headers: { "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET }) },
  });
};
const event = (type: string, object: object = {}) => ({ id: "evt_1", type, created: 1_700_000_000, data: { object } });

beforeEach(() => {
  handle.mockReset().mockResolvedValue(undefined);
  vi.mocked(settleCheckoutSession).mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("webhook: quarterly reorder events", () => {
  it.each(["invoice.paid", "invoice.payment_failed", "invoice.upcoming", "customer.subscription.updated", "customer.subscription.deleted"])(
    "%s goes to the billing handler",
    async (type) => {
      const res = await POST(signed(event(type)));
      expect(res.status).toBe(200);
      expect(handle).toHaveBeenCalledTimes(1);
    },
  );

  it("other events never reach the billing handler", async () => {
    await POST(signed(event("charge.refunded", { id: "ch_1", payment_intent: null })));
    expect(handle).not.toHaveBeenCalled();
  });

  it("a failing handler returns 500 so Stripe redelivers", async () => {
    handle.mockRejectedValueOnce(new Error("db down"));
    expect((await POST(signed(event("invoice.paid")))).status).toBe(500);
  });

  it("a paid checkout whose plan could not be recorded returns 500 for redelivery", async () => {
    vi.mocked(settleCheckoutSession).mockResolvedValue({ found: true, transitioned: true, mismatch: null, planFailed: true });
    const res = await POST(signed(event("checkout.session.completed", { id: "cs_1", metadata: { orderId: "o1" }, payment_status: "paid" })));
    expect(res.status).toBe(500);
  });

  it("an unsigned or badly signed request is rejected before any handler runs", async () => {
    const bad = new NextRequest("http://localhost/api/webhooks/stripe", { method: "POST", body: "{}", headers: { "stripe-signature": "t=1,v1=bad" } });
    expect((await POST(bad)).status).toBe(400);
    expect(handle).not.toHaveBeenCalled();
  });
});
