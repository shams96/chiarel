// Quarterly reorder plans (claudedocs/specs/quarterly-billing/PLAN.md).
// Stripe owns the schedule; this file keeps our ReorderPlan row in step with it.
//
// Lifecycle: held (paid at checkout, collection paused) -> active (released when the
// first order ships; first renewal 90 days after dispatch) -> past_due | paused ->
// cancelled. Every Stripe write carries an idempotency key, and every database
// transition is a conditional update, so a replayed webhook or a double click is a no-op.
import type Stripe from "stripe";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { REORDER_DAYS } from "@/lib/pricing";

export const PLAN_STATUSES = ["held", "active", "paused", "past_due", "cancelled"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

function idOf(v: string | { id: string } | null | undefined): string | null {
  if (!v) return null;
  return typeof v === "string" ? v : v.id;
}

/**
 * The PaymentIntent behind a session's first charge. A subscription-mode session has
 * no payment_intent of its own: the charge sits on its first invoice. Refunds and
 * disputes match orders on this id, so it has to be found.
 */
export async function paymentIntentForSession(session: Stripe.Checkout.Session): Promise<string | null> {
  const direct = idOf(session.payment_intent as string | { id: string } | null);
  if (direct) return direct;
  const invoiceId = idOf(session.invoice as string | { id: string } | null);
  if (!invoiceId) return null;
  return paymentIntentForInvoice(invoiceId);
}

export async function paymentIntentForInvoice(invoiceId: string): Promise<string | null> {
  const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ["payments"] });
  const payment = invoice.payments?.data?.[0]?.payment;
  return payment?.payment_intent ? idOf(payment.payment_intent as string | { id: string }) : null;
}

export type EnsurePlanResult = { plan: { id: string; status: string }; created: boolean } | null;

/**
 * Create the plan for a paid subscription-mode session, once (unique originOrderId),
 * and keep collection paused while it is still held. Safe to call on every settle.
 * Returns null for a session that is not a subscription.
 */
export async function ensurePlanForSession(
  orderId: string,
  session: Stripe.Checkout.Session,
): Promise<EnsurePlanResult> {
  if (session.mode !== "subscription") return null;
  const subscriptionId = idOf(session.subscription as string | { id: string } | null);
  const stripeCustomerId = idOf(session.customer as string | { id: string } | null);
  if (!subscriptionId || !stripeCustomerId) {
    throw new Error(`session ${session.id} is a subscription with no subscription or customer id`);
  }
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { id: true, email: true, customerId: true },
  });
  if (!order) throw new Error(`order ${orderId} not found for plan`);

  let plan: { id: string; status: string; releasedAt: Date | null };
  let created = false;
  try {
    plan = await db.reorderPlan.create({
      data: {
        email: order.email,
        customerId: order.customerId,
        stripeCustomerId,
        stripeSubscriptionId: subscriptionId,
        originOrderId: order.id,
        status: "held",
      },
      select: { id: true, status: true, releasedAt: true },
    });
    created = true;
    // Link the origin order too, so the admin order view can show its plan.
    await db.order.updateMany({ where: { id: order.id, planId: null }, data: { planId: plan.id } });
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") throw err;
    const existing = await db.reorderPlan.findUnique({
      where: { originOrderId: order.id },
      select: { id: true, status: true, releasedAt: true },
    });
    if (!existing) throw err;
    plan = existing;
  }

  // Still held (never released): make sure collection is paused. Harmless to repeat; once
  // the plan is released its status is no longer "held" and this is skipped for good.
  if (plan.status === "held" && !plan.releasedAt) {
    await holdSubscription(subscriptionId);
  }
  return { plan, created };
}

/** Pause collection so no invoice can be collected before the first delivery ships. */
export async function holdSubscription(subscriptionId: string): Promise<void> {
  await stripe.subscriptions.update(
    subscriptionId,
    { pause_collection: { behavior: "void" } },
    { idempotencyKey: `plan-hold-${subscriptionId}` },
  );
}

export type ReleaseOutcome = { planId: string; released: boolean; error?: string };

/**
 * The first order shipped: start the 90-day clock. Clears the pause and sets the trial
 * end to dispatch + 90 days, so the next (and first renewal) invoice is exactly then
 * (proven in SPIKE.md). A Stripe failure leaves the plan held and logged, never throws:
 * the shipment must still save, and `/admin/plans` offers a retry.
 */
export async function releasePlansForOrder(orderId: string, shippedAt: Date): Promise<ReleaseOutcome[]> {
  const plans = await db.reorderPlan.findMany({
    where: { originOrderId: orderId, status: "held" },
    select: { id: true, stripeSubscriptionId: true },
  });
  const outcomes: ReleaseOutcome[] = [];
  for (const plan of plans) {
    const renewAt = new Date(shippedAt.getTime() + REORDER_DAYS * DAY_MS);
    const trialEnd = Math.floor(renewAt.getTime() / 1000);
    try {
      await stripe.subscriptions.update(
        plan.stripeSubscriptionId,
        { pause_collection: "", trial_end: trialEnd, proration_behavior: "none" },
        { idempotencyKey: `plan-release-${plan.id}-${trialEnd}` },
      );
      const moved = await db.reorderPlan.updateMany({
        where: { id: plan.id, status: "held" },
        data: { status: "active", releasedAt: new Date(), nextRenewalAt: renewAt },
      });
      outcomes.push({ planId: plan.id, released: moved.count > 0 });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[alert] plan.release_failed plan=${plan.id} order=${orderId}`, message);
      outcomes.push({ planId: plan.id, released: false, error: message });
    }
  }
  return outcomes;
}

function periodEnd(sub: Stripe.Subscription): Date | null {
  const end = sub.items?.data?.[0]?.current_period_end;
  return typeof end === "number" ? new Date(end * 1000) : null;
}

/** Map Stripe's subscription state onto ours. Pure, so it is easy to test. */
export function planStateFromSubscription(
  sub: Pick<Stripe.Subscription, "status" | "pause_collection">,
  current: { status: string; releasedAt: Date | null },
): PlanStatus {
  if (sub.status === "canceled") return "cancelled";
  if (current.status === "cancelled") return "cancelled";
  if (sub.status === "past_due" || sub.status === "unpaid") return "past_due";
  // Not yet released: the pause is ours, it is the hold, not a customer pause.
  if (!current.releasedAt) return "held";
  if (sub.pause_collection) return "paused";
  return "active";
}

/** Overwrite our plan from Stripe's subscription (customer.subscription.updated). */
export async function syncPlanFromSubscription(sub: Stripe.Subscription): Promise<void> {
  const plan = await db.reorderPlan.findUnique({
    where: { stripeSubscriptionId: sub.id },
    select: { id: true, status: true, releasedAt: true },
  });
  if (!plan) return; // a subscription that is not one of ours (or created before the plan row)
  const status = planStateFromSubscription(sub, plan);
  const live = status === "active" || status === "past_due";
  await db.reorderPlan.updateMany({
    where: { id: plan.id, status: { not: "cancelled" } },
    data: {
      status,
      nextRenewalAt: live ? periodEnd(sub) : undefined,
      ...(status === "cancelled" ? { cancelledAt: new Date() } : {}),
    },
  });
}

/** customer.subscription.deleted. Returns true only for the call that cancelled it. */
export async function cancelPlanForSubscription(subscriptionId: string): Promise<boolean> {
  const moved = await db.reorderPlan.updateMany({
    where: { stripeSubscriptionId: subscriptionId, status: { not: "cancelled" } },
    data: { status: "cancelled", cancelledAt: new Date(), nextRenewalAt: null },
  });
  return moved.count > 0;
}
