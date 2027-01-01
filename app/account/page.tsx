import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ORDERS_EMAIL } from "@/lib/seo";
import { orderLineProduct, productHref } from "@/lib/products";
import { orderTotalLabel, orderTotalText } from "@/lib/order-total";
import { CUSTOMER_COOKIE, resolveCustomerSession } from "@/lib/customer-session";
import SignOutButton from "@/components/account/SignOutButton";
import SessionKeepAlive from "@/components/account/SessionKeepAlive";
import ManagePlanButton from "@/components/account/ManagePlanButton";
import { REORDER_DAYS } from "@/lib/pricing";

export const metadata = { title: "Account", robots: { index: false, follow: false } };
// Reads the session cookie, so it can never be prerendered or cached.
export const dynamic = "force-dynamic";

const FULFILMENT: Record<string, string> = {
  unfulfilled: "Being prepared",
  packed: "Packed",
  shipped: "On its way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

type PlanView = {
  status: string;
  nextRenewalAt: Date | null;
  perDelivery: number;
};

// What the plan is doing, in plain words. Renewal dates only appear once the first
// delivery has shipped (until then the plan is held and nothing can be charged).
function planSummary(plan: PlanView): string {
  switch (plan.status) {
    case "held":
      return `Your first renewal is charged ${REORDER_DAYS} days after your first delivery ships.`;
    case "past_due":
      return "Your last renewal payment did not go through. Open Manage plan to update your card; we will retry.";
    case "paused":
      return "Renewals are paused. No charge will be made until it resumes.";
    default:
      return plan.nextRenewalAt
        ? `Next renewal ${dateFormat.format(plan.nextRenewalAt)}.`
        : `Renews every ${REORDER_DAYS} days.`;
  }
}

function PlanCard({ plan }: { plan: PlanView }) {
  return (
    <div className="mt-10 border border-ink/15 p-6">
      <p className="text-[12px] uppercase tracking-[0.16em] text-ink">Quarterly reorder</p>
      <p className="mt-3 text-sm leading-relaxed text-ink">{planSummary(plan)}</p>
      {plan.perDelivery > 0 && (
        <p className="mt-2 text-[13px] leading-relaxed text-ink">
          ${plan.perDelivery} every {REORDER_DAYS} days, before tax. Complimentary shipping.
        </p>
      )}
      <ManagePlanButton />
    </div>
  );
}

function SubscriptionCare() {
  return (
    <div className="mt-10 border border-ink/15 p-6">
      <p className="text-[12px] uppercase tracking-[0.16em] text-ink">Reorder Care</p>
      <p className="mt-3 text-sm leading-relaxed text-ink">
        <a href={`mailto:${ORDERS_EMAIL}`} className="border-b border-ochre pb-0.5 text-ochre">
          {ORDERS_EMAIL}
        </a>
      </p>
      <p className="mt-4 text-[13px] leading-relaxed text-ink">
        There is no commitment. Quarterly reorders renew every 90 days and can be adjusted whenever you ask.
      </p>
      <Link
        href="/contact"
        className="mt-5 inline-block text-[12px] uppercase tracking-[0.14em] text-ink underline underline-offset-4"
      >
        All contact details
      </Link>
    </div>
  );
}

export default async function AccountPage() {
  const raw = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  let auth;
  try {
    auth = await resolveCustomerSession(raw);
  } catch {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16 md:py-24">
        <h1 className="font-serif text-4xl">Your Ritual</h1>
        <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink">
          Your account is temporarily unavailable. Please try again in a moment. You can still{" "}
          <Link href="/shop" className="text-ink underline underline-offset-4">
            order as a guest
          </Link>
          .
        </p>
      </div>
    );
  }
  if (!auth) redirect("/account/login");

  const orders = await db.order.findMany({
    where: { customerId: auth.customer.id, status: { in: ["paid", "refunded"] } },
    orderBy: { createdAt: "desc" },
    include: { items: { include: { product: true } } },
  });

  // The customer's live quarterly reorder plan, if any. The same email-link rule as the portal
  // route: the email was verified at sign-in, so it also claims a plan bought as a guest.
  const livePlan = await db.reorderPlan
    .findFirst({
      where: {
        status: { not: "cancelled" },
        OR: [{ customerId: auth.customer.id }, { email: { equals: auth.customer.email, mode: "insensitive" } }],
      },
      orderBy: { createdAt: "desc" },
      include: { originOrder: { include: { items: true } } },
    })
    .catch(() => null);
  const plan: PlanView | null = livePlan
    ? {
        status: livePlan.status,
        nextRenewalAt: livePlan.nextRenewalAt,
        perDelivery: livePlan.originOrder.items
          .filter((i) => i.mode === "subscription")
          .reduce((sum, i) => sum + i.unitPrice * i.qty, 0),
      }
    : null;

  return (
    <div className="mx-auto max-w-3xl px-6 py-16 md:py-24">
      <SessionKeepAlive />
      <h1 className="font-serif text-4xl">Your Ritual</h1>
      <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink">
        Signed in as <span className="break-all text-ink">{auth.customer.email}</span>. <SignOutButton />
      </p>

      <h2 className="mt-12 text-[12px] uppercase tracking-[0.16em] text-ink">Orders</h2>
      {orders.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-ink">
          No orders on this address yet.{" "}
          <Link href="/shop" className="text-ink underline underline-offset-4">
            Visit the shop
          </Link>
        </p>
      ) : (
        <ul className="mt-4 space-y-6">
          {orders.map((o) => (
            <li key={o.id} className="border border-ink/15 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm">
                  Order <span className="text-ink">#{o.id.slice(-8).toUpperCase()}</span>
                  <span className="text-ink"> · {dateFormat.format(o.createdAt)}</span>
                </p>
                <p className="text-sm">
                  {orderTotalText(o)}
                  {orderTotalLabel(o) !== "Total" && <span className="text-ink"> incl. tax</span>}
                </p>
              </div>
              <p className="mt-2 text-[13px] text-ink">
                {FULFILMENT[o.fulfilmentStatus] ?? o.fulfilmentStatus}
                {o.trackingNumber && (
                  <span className="text-ink">
                    {" "}
                    · {o.trackingCarrier ? `${o.trackingCarrier} ` : ""}tracking {o.trackingNumber}
                  </span>
                )}
              </p>
              <ul className="mt-4 space-y-2 border-t border-ink/10 pt-4">
                {o.items.map((i) => (
                  <li key={i.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span>
                      {orderLineProduct(i.productSlug, i.product).name}
                      <span className="text-ink"> · Qty {i.qty}</span>
                    </span>
                    <Link
                      href={productHref(i.productSlug)}
                      className="shrink-0 text-[12px] uppercase tracking-[0.14em] text-ink underline underline-offset-4"
                    >
                      Reorder
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {plan && <PlanCard plan={plan} />}
      <SubscriptionCare />
    </div>
  );
}
