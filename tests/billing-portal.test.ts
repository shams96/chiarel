import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

type Plan = { id: string; customerId: string | null; email: string; status: string; stripeCustomerId: string };
const plans: Plan[] = [];
let session: { customer: { id: string; email: string } } | null = null;

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "cookie" }) }) }));
vi.mock("@/lib/customer-session", () => ({
  CUSTOMER_COOKIE: "chiarel_session",
  resolveCustomerSession: async () => session,
}));
vi.mock("@/lib/db", () => ({
  db: {
    reorderPlan: {
      // Honours the one filter shape the route uses, including the owner match.
      findFirst: async ({ where }: any) => {
        const ownerIs = (p: Plan) =>
          where.OR.some(
            (c: any) => (c.customerId && p.customerId === c.customerId) ||
              (c.email && p.email.toLowerCase() === c.email.equals.toLowerCase()),
          );
        return plans.filter((p) => p.status !== "cancelled" && ownerIs(p)).at(-1) ?? null;
      },
    },
  },
}));
const createPortalSession = vi.fn();
vi.mock("@/lib/billing/portal", () => ({ createPortalSession: (...a: unknown[]) => createPortalSession(...a) }));

const { POST } = await import("@/app/api/account/billing-portal/route");

let ip = 0;
const call = (body?: unknown) =>
  POST(
    new NextRequest("https://chiarel.com/api/account/billing-portal", {
      method: "POST",
      headers: { "x-forwarded-for": `10.0.0.${++ip}`, origin: "https://chiarel.com" },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );

beforeEach(() => {
  plans.length = 0;
  session = null;
  createPortalSession.mockReset();
  createPortalSession.mockResolvedValue("https://billing.stripe.com/p/session/test");
});

describe("POST /api/account/billing-portal", () => {
  it("rejects a visitor who is not signed in", async () => {
    plans.push({ id: "p1", customerId: "c1", email: "a@example.com", status: "active", stripeCustomerId: "cus_A" });
    const res = await call();
    expect(res.status).toBe(401);
    expect(createPortalSession).not.toHaveBeenCalled();
  });

  it("opens the portal for the signed-in customer's own plan, returning to /account", async () => {
    session = { customer: { id: "c1", email: "a@example.com" } };
    plans.push({ id: "p1", customerId: "c1", email: "a@example.com", status: "active", stripeCustomerId: "cus_A" });
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: "https://billing.stripe.com/p/session/test" });
    expect(createPortalSession).toHaveBeenCalledWith("cus_A", "https://chiarel.com/account");
  });

  it("claims a plan bought as a guest through the verified email, case-insensitively", async () => {
    session = { customer: { id: "c1", email: "Guest@Example.com" } };
    plans.push({ id: "p1", customerId: null, email: "guest@example.com", status: "held", stripeCustomerId: "cus_G" });
    expect((await call()).status).toBe(200);
    expect(createPortalSession).toHaveBeenCalledWith("cus_G", "https://chiarel.com/account");
  });

  it("never reaches another customer's plan, whatever the request body says", async () => {
    session = { customer: { id: "c1", email: "a@example.com" } };
    plans.push({ id: "p2", customerId: "c2", email: "b@example.com", status: "active", stripeCustomerId: "cus_B" });
    const res = await call({ stripeCustomerId: "cus_B", customerId: "c2" });
    expect(res.status).toBe(404);
    expect(createPortalSession).not.toHaveBeenCalled();
  });

  it("offers nothing for a cancelled plan", async () => {
    session = { customer: { id: "c1", email: "a@example.com" } };
    plans.push({ id: "p1", customerId: "c1", email: "a@example.com", status: "cancelled", stripeCustomerId: "cus_A" });
    expect((await call()).status).toBe(404);
  });
});
