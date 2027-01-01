import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import Stripe from "stripe";

type Line = {
  id: string;
  slug: string;
  mode: "ninetyDay" | "subscription" | "oneTime";
  qty: number;
  unitPrice: number;
  product: { name: string; image: string; descriptor: string };
};
const cartState = { lines: [] as Line[], subtotal: 0, savings: 0 };
const rate = { limited: false };

const orderCreate = vi.fn();
const orderUpdate = vi.fn();
const customersList = vi.fn();
const customersCreate = vi.fn();
const customersUpdate = vi.fn();
const sessionsCreate = vi.fn();
const sessionsRetrieve = vi.fn();
const orderFindFirst = vi.fn();
const customerAuth = { current: null as null | { customer: { id: string } } };

vi.mock("@/lib/cart-server", () => ({
  getCartWithTotals: async () => ({ cartId: "cart_1", ...cartState, count: 0 }),
  getOrCreateCart: async () => ({ id: "cart_1" }),
}));
vi.mock("@/lib/rate-limit", () => ({ isRateLimited: () => rate.limited, clientIp: () => "1.2.3.4" }));
vi.mock("@/lib/products", () => ({ getProductOrThrow: () => ({ price: { subscription: 118 } }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/customer-session", () => ({
  CUSTOMER_COOKIE: "chiarel_session",
  resolveCustomerSession: async () => customerAuth.current,
}));
vi.mock("@/lib/db", () => ({
  db: {
    order: {
      create: (...a: unknown[]) => orderCreate(...a),
      update: (...a: unknown[]) => orderUpdate(...a),
      findFirst: (...a: unknown[]) => orderFindFirst(...a),
    },
  },
}));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    customers: {
      list: (...a: unknown[]) => customersList(...a),
      create: (...a: unknown[]) => customersCreate(...a),
      update: (...a: unknown[]) => customersUpdate(...a),
    },
    checkout: {
      sessions: {
        create: (...a: unknown[]) => sessionsCreate(...a),
        retrieve: (...a: unknown[]) => sessionsRetrieve(...a),
      },
    },
  },
}));

const { POST } = await import("@/app/api/checkout/route");

const line = (over: Partial<Line> = {}): Line => ({
  id: "i1",
  slug: "chiarel-essence",
  mode: "oneTime",
  qty: 1,
  unitPrice: 100,
  product: { name: "Essence", image: "/e.png", descriptor: "d" },
  ...over,
});

const validBody = {
  email: "a@b.com",
  firstName: "Ada",
  lastName: "Lovelace",
  address: "1 Main St",
  city: "Austin",
  country: "US",
  state: "TX",
  zip: "78701",
  termsAccepted: true,
  termsVersion: "2026-09",
};

const checkout = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/checkout", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { origin: "https://chiarel.com" },
    }),
  );

function setCart(lines: Line[]) {
  cartState.lines = lines;
  cartState.subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  cartState.savings = 0;
}

beforeEach(() => {
  vi.clearAllMocks();
  rate.limited = false;
  setCart([line()]);
  orderCreate.mockImplementation(async ({ data }) => ({ id: "order_1", ...data }));
  orderUpdate.mockResolvedValue({});
  customersList.mockResolvedValue({ data: [] });
  customersCreate.mockResolvedValue({ id: "cus_new" });
  customersUpdate.mockResolvedValue({ id: "cus_old" });
  sessionsCreate.mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/c/cs_1" });
  orderFindFirst.mockResolvedValue(null);
  sessionsRetrieve.mockReset();
  customerAuth.current = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("checkout: request validation", () => {
  it("returns 429 when rate limited, before touching anything", async () => {
    rate.limited = true;
    const res = await checkout(validBody);
    expect(res.status).toBe(429);
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it("rejects an unsupported country", async () => {
    expect((await checkout({ ...validBody, country: "FR" })).status).toBe(400);
  });

  it("rejects a missing body", async () => {
    expect((await checkout(null)).status).toBe(400);
  });

  it("names the missing fields", async () => {
    const res = await checkout({ ...validBody, firstName: "  ", city: undefined });
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error).toContain("firstName");
    expect(error).toContain("city");
  });

  it("requires a state for US but not for Italy", async () => {
    expect((await checkout({ ...validBody, state: undefined })).status).toBe(400);
    const it = await checkout({ ...validBody, country: "IT", state: undefined });
    expect(it.status).toBe(201);
  });

  it("rejects a missing zip and an email without @", async () => {
    expect((await checkout({ ...validBody, zip: "" })).status).toBe(400);
    expect((await checkout({ ...validBody, email: "nope" })).status).toBe(400);
  });

  it("makes the postal code optional for the UAE only", async () => {
    const ae = { ...validBody, country: "AE", state: undefined, zip: "" };
    expect((await checkout(ae)).status).toBe(201);
    expect(orderCreate.mock.calls[0][0].data.zip).toBe("");
    const addr = customersCreate.mock.calls[0][0].address;
    expect(addr.postal_code).toBeUndefined();
    expect(addr.country).toBe("AE");
    expect((await checkout({ ...ae, zip: undefined })).status).toBe(201);
    expect((await checkout({ ...validBody, country: "CA", zip: "" })).status).toBe(400);
    expect((await checkout({ ...ae, zip: 12345 })).status).toBe(400);
  });

  it("still sends a UAE postal code when one is given", async () => {
    expect((await checkout({ ...validBody, country: "AE", state: undefined, zip: "00000" })).status).toBe(201);
    expect(customersCreate.mock.calls[0][0].address.postal_code).toBe("00000");
  });

  it("requires terms acceptance on the server", async () => {
    expect((await checkout({ ...validBody, termsAccepted: false })).status).toBe(400);
    expect((await checkout({ ...validBody, termsAccepted: "true" })).status).toBe(400);
    expect((await checkout({ ...validBody, termsVersion: "" })).status).toBe(400);
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it("rejects an empty cart", async () => {
    setCart([]);
    const res = await checkout(validBody);
    expect(res.status).toBe(400);
    expect(orderCreate).not.toHaveBeenCalled();
  });
});

describe("checkout: totals", () => {
  it("ships every order free, with no Shipping line item", async () => {
    setCart([line({ unitPrice: 100 })]);
    await checkout(validBody);
    const data = orderCreate.mock.calls[0][0].data;
    expect(data).toMatchObject({ subtotal: 100, shipping: 0, total: 100 });
    expect(sessionsCreate.mock.calls[0][0].line_items).toHaveLength(1);
  });

  it("ships a subscription under 150 free (no Shipping line item)", async () => {
    setCart([line({ mode: "subscription", unitPrice: 118 })]);
    await checkout(validBody);
    expect(orderCreate.mock.calls[0][0].data).toMatchObject({ subtotal: 118, shipping: 0, total: 118 });
    expect(sessionsCreate.mock.calls[0][0].line_items).toHaveLength(1);
  });

  it("ships the whole bag free when any line is a Ritual Plan", async () => {
    setCart([line({ mode: "ninetyDay", unitPrice: 100 }), line({ id: "i2", slug: "other", unitPrice: 20 })]);
    await checkout(validBody);
    expect(orderCreate.mock.calls[0][0].data).toMatchObject({ shipping: 0 });
  });

  it("ships free at exactly 150", async () => {
    setCart([line({ unitPrice: 150 })]);
    await checkout(validBody);
    const data = orderCreate.mock.calls[0][0].data;
    expect(data).toMatchObject({ shipping: 0, total: 150 });
    expect(sessionsCreate.mock.calls[0][0].line_items).toHaveLength(1);
  });

  it("sends Stripe the server-computed price in cents, not anything from the request", async () => {
    setCart([line({ unitPrice: 189.5, qty: 2 })]);
    await checkout({ ...validBody, total: 1, unitPrice: 1, lineItems: [] });
    const item = sessionsCreate.mock.calls[0][0].line_items[0];
    expect(item.price_data.unit_amount).toBe(18950);
    expect(item.quantity).toBe(2);
    expect(item.price_data.currency).toBe("usd");
  });

  it("never writes a founders credit on the order", async () => {
    setCart([line({ slug: "n1-neck-decollete", mode: "ninetyDay", unitPrice: 236 })]);
    await checkout(validBody);
    expect(orderCreate.mock.calls[0][0].data.founding100Credit).toBeUndefined();
  });
});

describe("checkout: order and Stripe session", () => {
  it("creates a pending order with a terms timestamp and the cart lines", async () => {
    await checkout(validBody);
    const data = orderCreate.mock.calls[0][0].data;
    expect(data.status).toBe("pending");
    expect(data.termsVersion).toBe("2026-09");
    expect(data.termsAcceptedAt).toBeInstanceOf(Date);
    expect(data.items.create).toEqual([
      { productSlug: "chiarel-essence", mode: "oneTime", qty: 1, unitPrice: 100 },
    ]);
  });

  it("drops state for countries that do not use one", async () => {
    await checkout({ ...validBody, country: "IT", state: "RM" });
    expect(orderCreate.mock.calls[0][0].data.state).toBeNull();
  });

  it("returns 201 with the order id and Stripe URL, and links the session to the order", async () => {
    const res = await checkout(validBody);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      orderId: "order_1",
      checkoutUrl: "https://checkout.stripe.com/c/cs_1",
    });
    expect(orderUpdate).toHaveBeenCalledWith({
      where: { id: "order_1" },
      data: { stripeSessionId: "cs_1" },
    });
    const args = sessionsCreate.mock.calls[0][0];
    expect(args.metadata).toEqual({ orderId: "order_1" });
    expect(args.success_url).toBe("https://chiarel.com/order/order_1?session_id={CHECKOUT_SESSION_ID}");
    expect(args.cancel_url).toBe("https://chiarel.com/checkout");
    expect(args.automatic_tax).toEqual({ enabled: true });
  });

  it("carries the order id on the PaymentIntent so a failed payment can find its order", async () => {
    await checkout(validBody);
    expect(sessionsCreate.mock.calls[0][0].payment_intent_data).toEqual({ metadata: { orderId: "order_1" } });
  });

  it("limits how long the session can be paid, and records the same expiry on the order", async () => {
    const before = Math.floor(Date.now() / 1000);
    await checkout(validBody);
    const expiresAt = sessionsCreate.mock.calls[0][0].expires_at;
    expect(expiresAt - before).toBeGreaterThanOrEqual(30 * 60);
    expect(expiresAt - before).toBeLessThanOrEqual(60 * 60);
    expect(Math.floor(orderCreate.mock.calls[0][0].data.sessionExpiresAt.getTime() / 1000)).toBe(expiresAt);
  });

  it("passes an idempotency key so a retried request cannot open a second session", async () => {
    await checkout(validBody);
    expect(sessionsCreate.mock.calls[0][1]).toEqual({ idempotencyKey: "checkout-session-order_1" });
  });

  it("reuses an existing Stripe customer only when the address on file matches, and never rewrites it", async () => {
    customersList.mockResolvedValue({
      data: [{ id: "cus_old", address: { line1: validBody.address, postal_code: validBody.zip, country: validBody.country } }],
    });
    await checkout(validBody);
    expect(customersCreate).not.toHaveBeenCalled();
    expect(customersUpdate).not.toHaveBeenCalled();
    expect(sessionsCreate.mock.calls[0][0].customer).toBe("cus_old");
  });

  it("creates a new customer, leaving the old one untouched, when the email matches but the address differs", async () => {
    customersList.mockResolvedValue({
      data: [{ id: "cus_old", address: { line1: "9 Other Rd", postal_code: "99999", country: "US" } }],
    });
    await checkout(validBody);
    expect(customersUpdate).not.toHaveBeenCalled();
    expect(customersCreate).toHaveBeenCalledTimes(1);
    expect(sessionsCreate.mock.calls[0][0].customer).toBe("cus_new");
  });

  it("creates a customer when none exists", async () => {
    await checkout(validBody);
    expect(customersCreate).toHaveBeenCalledTimes(1);
    expect(sessionsCreate.mock.calls[0][0].customer).toBe("cus_new");
  });

  it("returns 502 when Stripe gives no checkout URL", async () => {
    sessionsCreate.mockResolvedValue({ id: "cs_1", url: null });
    expect((await checkout(validBody)).status).toBe(502);
  });
});

describe("checkout: customer link and session reuse", () => {
  it("links the order to the signed-in customer", async () => {
    customerAuth.current = { customer: { id: "cust_9" } };
    await checkout(validBody);
    expect(orderCreate.mock.calls[0][0].data.customerId).toBe("cust_9");
  });

  it("leaves a guest order unlinked", async () => {
    await checkout(validBody);
    expect(orderCreate.mock.calls[0][0].data.customerId).toBeNull();
  });

  it("stores a fingerprint of the bag and buyer, the same for the same checkout", async () => {
    await checkout(validBody);
    await checkout({ ...validBody, email: "A@B.com" });
    const [a, b] = orderCreate.mock.calls.map((c) => c[0].data.checkoutFingerprint);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(b).toBe(a);
  });

  it("changes the fingerprint when the bag or the address changes", async () => {
    await checkout(validBody);
    setCart([line({ qty: 2 })]);
    await checkout(validBody);
    await checkout({ ...validBody, address: "2 Other St" });
    const fps = orderCreate.mock.calls.map((c) => c[0].data.checkoutFingerprint);
    expect(new Set(fps).size).toBe(3);
  });

  it("returns the still-open session of an identical unpaid checkout instead of creating another", async () => {
    orderFindFirst.mockResolvedValue({ id: "order_old", stripeSessionId: "cs_old" });
    sessionsRetrieve.mockResolvedValue({ status: "open", url: "https://checkout.stripe.com/c/cs_old" });
    const res = await checkout(validBody);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ orderId: "order_old", checkoutUrl: "https://checkout.stripe.com/c/cs_old" });
    expect(orderCreate).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("only looks for pending, unexpired orders with the same fingerprint", async () => {
    await checkout(validBody);
    const where = orderFindFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ status: "pending", stripeSessionId: { not: null } });
    expect(where.sessionExpiresAt.gt).toBeInstanceOf(Date);
    expect(where.checkoutFingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("starts a fresh session when the old one is no longer open", async () => {
    orderFindFirst.mockResolvedValue({ id: "order_old", stripeSessionId: "cs_old" });
    sessionsRetrieve.mockResolvedValue({ status: "expired", url: null });
    const res = await checkout(validBody);
    expect(res.status).toBe(201);
    expect(sessionsCreate).toHaveBeenCalledTimes(1);
  });

  it("starts a fresh session when Stripe cannot be asked about the old one", async () => {
    orderFindFirst.mockResolvedValue({ id: "order_old", stripeSessionId: "cs_old" });
    sessionsRetrieve.mockRejectedValue(new Error("network"));
    expect((await checkout(validBody)).status).toBe(201);
  });
});

describe("checkout: automatic tax fallback", () => {
  it("retries without automatic tax only for the head-office-address error", async () => {
    sessionsCreate
      .mockRejectedValueOnce(
        new Stripe.errors.StripeInvalidRequestError({
          type: "invalid_request_error",
          message: "You must have a valid head office address to enable automatic tax",
        }),
      )
      .mockResolvedValueOnce({ id: "cs_2", url: "https://checkout.stripe.com/c/cs_2" });
    const res = await checkout(validBody);
    expect(res.status).toBe(201);
    expect(sessionsCreate).toHaveBeenCalledTimes(2);
    expect(sessionsCreate.mock.calls[1][0].automatic_tax).toBeUndefined();
  });

  it("logs a searchable alert for every order charged without tax, and keeps the payment protections", async () => {
    sessionsCreate
      .mockRejectedValueOnce(
        new Stripe.errors.StripeInvalidRequestError({
          type: "invalid_request_error",
          message: "You must have a valid head office address to enable automatic tax",
        }),
      )
      .mockResolvedValueOnce({ id: "cs_2", url: "https://checkout.stripe.com/c/cs_2" });
    await checkout(validBody);
    expect(String((console.error as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain(
      "[alert] checkout.no_tax_fallback order=order_1",
    );
    const fallback = sessionsCreate.mock.calls[1][0];
    expect(fallback.payment_intent_data).toEqual({ metadata: { orderId: "order_1" } });
    expect(fallback.expires_at).toBeGreaterThan(0);
  });

  it("does not swallow other Stripe errors", async () => {
    sessionsCreate.mockRejectedValue(
      new Stripe.errors.StripeInvalidRequestError({ type: "invalid_request_error", message: "No such price" }),
    );
    const res = await checkout(validBody);
    expect(res.status).toBe(503);
    expect(sessionsCreate).toHaveBeenCalledTimes(1);
  });

  it("returns a JSON 503 when the database fails", async () => {
    orderCreate.mockRejectedValue(new Error("db down"));
    const res = await checkout(validBody);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBeTruthy();
  });
});

describe("checkout: quarterly reorder becomes a Stripe subscription", () => {
  const reorder = (over: Partial<Line> = {}) => line({ mode: "subscription", unitPrice: 453, ...over });

  it("a bag with only a reorder line is a subscription session renewing every 90 days", async () => {
    setCart([reorder()]);
    await checkout(validBody);
    const args = sessionsCreate.mock.calls[0][0];
    expect(args.mode).toBe("subscription");
    expect(args.line_items).toHaveLength(1);
    expect(args.line_items[0].price_data).toMatchObject({
      unit_amount: 45300,
      tax_behavior: "exclusive",
      recurring: { interval: "day", interval_count: 90 },
    });
  });

  it("carries the order id on the subscription (not on a PaymentIntent, which this mode forbids)", async () => {
    setCart([reorder()]);
    await checkout(validBody);
    const args = sessionsCreate.mock.calls[0][0];
    expect(args.subscription_data).toEqual({ metadata: { orderId: "order_1" } });
    expect(args.metadata).toEqual({ orderId: "order_1" });
    expect(args.payment_intent_data).toBeUndefined();
  });

  it("states the renewal terms beside the pay button", async () => {
    setCart([reorder()]);
    await checkout(validBody);
    const message = sessionsCreate.mock.calls[0][0].custom_text.submit.message as string;
    expect(message).toContain("90 days");
    expect(message).toContain("cancel");
  });

  it("a mixed bag renews only the reorder line; the rest is charged once on the same invoice", async () => {
    setCart([reorder(), line({ id: "i2", slug: "other", mode: "oneTime", unitPrice: 189 }), line({ id: "i3", slug: "third", mode: "ninetyDay", unitPrice: 453 })]);
    await checkout(validBody);
    const items = sessionsCreate.mock.calls[0][0].line_items;
    expect(items).toHaveLength(3);
    expect(items[0].price_data.recurring).toEqual({ interval: "day", interval_count: 90 });
    expect(items[1].price_data.recurring).toBeUndefined();
    expect(items[2].price_data.recurring).toBeUndefined();
    expect(sessionsCreate.mock.calls[0][0].mode).toBe("subscription");
  });

  it("a bag with no reorder line stays a plain one-time payment with no renewal anywhere", async () => {
    setCart([line({ mode: "ninetyDay", unitPrice: 453 }), line({ id: "i2", slug: "other", mode: "oneTime" })]);
    await checkout(validBody);
    const args = sessionsCreate.mock.calls[0][0];
    expect(args.mode).toBe("payment");
    expect(args.subscription_data).toBeUndefined();
    expect(args.custom_text).toBeUndefined();
    expect(args.line_items.every((i: any) => i.price_data.recurring === undefined)).toBe(true);
  });

  it("the no-tax fallback is also a subscription session, with the same protections", async () => {
    setCart([reorder()]);
    sessionsCreate
      .mockRejectedValueOnce(
        new Stripe.errors.StripeInvalidRequestError({
          type: "invalid_request_error",
          message: "You must have a valid head office address to enable automatic tax",
        }),
      )
      .mockResolvedValueOnce({ id: "cs_2", url: "https://checkout.stripe.com/c/cs_2" });
    await checkout(validBody);
    const fallback = sessionsCreate.mock.calls[1][0];
    expect(fallback.mode).toBe("subscription");
    expect(fallback.automatic_tax).toBeUndefined();
    expect(fallback.subscription_data).toEqual({ metadata: { orderId: "order_1" } });
    expect(fallback.line_items[0].price_data.recurring.interval_count).toBe(90);
  });
});

