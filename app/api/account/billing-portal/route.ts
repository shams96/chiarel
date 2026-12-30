import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { withApiErrorHandling } from "@/lib/api-error";
import { CUSTOMER_COOKIE, resolveCustomerSession } from "@/lib/customer-session";
import { db } from "@/lib/db";
import { isRateLimited, clientIp } from "@/lib/rate-limit";
import { trustedOrigin } from "@/lib/site-origin";
import { createPortalSession } from "@/lib/billing/portal";

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 10 * 60 * 1000;

// Opens the Stripe-hosted portal for the signed-in customer's quarterly reorder plan.
// The Stripe customer id is read from OUR plan row for the session's own customer, never
// from the request, so one customer cannot open another's portal. The body is ignored.
export const POST = withApiErrorHandling(async (req: NextRequest) => {
  if (isRateLimited(`billing-portal:${clientIp(req)}`, MAX_ATTEMPTS, WINDOW_MS)) {
    return NextResponse.json({ error: "Too many requests. Please try again in a few minutes." }, { status: 429 });
  }

  const auth = await resolveCustomerSession((await cookies()).get(CUSTOMER_COOKIE)?.value).catch(() => null);
  if (!auth) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  // The email was verified by the sign-in code, so it also claims a plan bought as a guest
  // before the account existed (the same rule that attaches guest orders at sign-in).
  const plan = await db.reorderPlan.findFirst({
    where: {
      status: { not: "cancelled" },
      OR: [{ customerId: auth.customer.id }, { email: { equals: auth.customer.email, mode: "insensitive" } }],
    },
    orderBy: { createdAt: "desc" },
    select: { stripeCustomerId: true },
  });
  if (!plan) return NextResponse.json({ error: "No active reorder plan found." }, { status: 404 });

  const origin = trustedOrigin(req.headers.get("origin"), req.url);
  const url = await createPortalSession(plan.stripeCustomerId, `${origin}/account`);
  return NextResponse.json({ url }, { status: 200 });
});
