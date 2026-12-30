// Stripe subscription and invoice events for quarterly reorder plans
// (claudedocs/specs/quarterly-billing/PLAN.md §5). The route verifies the signature and calls
// this; a thrown error becomes a 500 so Stripe redelivers. Every handler is safe to replay:
// orders are unique per invoice, state moves are conditional updates, emails follow the move.
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { sendOrderConfirmation } from "@/lib/order-email";
import { sendPlanEmail } from "@/lib/billing/emails";
import { createRenewalOrder, subscriptionIdOfInvoice } from "@/lib/billing/renewal";
import { cancelPlanForSubscription, syncPlanFromSubscription } from "@/lib/billing/plan";

export const BILLING_EVENT_TYPES = [
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.upcoming",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;

const REMINDER_DEDUPE_MS = 3 * 24 * 60 * 60 * 1000;

export function isBillingEvent(type: string): boolean {
  return (BILLING_EVENT_TYPES as readonly string[]).includes(type);
}

async function mailOrLog(label: string, send: () => Promise<void>): Promise<void> {
  // Never let a mail problem fail the webhook or trigger a redelivery.
  await send().catch((err) => console.error(`[billing-email] ${label} failed:`, err));
}

export async function handleBillingEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "invoice.paid": {
      const result = await createRenewalOrder(event.data.object as Stripe.Invoice);
      if (result.created) {
        // The confirmation records when it was sent, so a redelivery cannot send it twice.
        await mailOrLog(`renewal confirmation ${result.orderId}`, () => sendOrderConfirmation(result.orderId));
      }
      return;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.billing_reason !== "subscription_cycle") return;
      const subscriptionId = subscriptionIdOfInvoice(invoice);
      if (!subscriptionId) return;
      // Only a live plan goes past due; a cancelled or held one is left alone.
      const moved = await db.reorderPlan.updateMany({
        where: { stripeSubscriptionId: subscriptionId, status: { in: ["active", "past_due"] } },
        data: { status: "past_due" },
      });
      // Stripe retries and fires this each time; tell the customer on the first attempt only.
      if (moved.count > 0 && invoice.attempt_count === 1) {
        const plan = await db.reorderPlan.findUnique({
          where: { stripeSubscriptionId: subscriptionId },
          select: { email: true },
        });
        if (plan) await mailOrLog(`payment failed ${subscriptionId}`, () => sendPlanEmail(plan.email, "payment_failed", {}));
      }
      return;
    }

    case "invoice.upcoming": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = subscriptionIdOfInvoice(invoice);
      if (!subscriptionId) return;
      const now = new Date();
      // Claim the reminder first: only the call that moves lastReminderAt sends the email.
      const claimed = await db.reorderPlan.updateMany({
        where: {
          stripeSubscriptionId: subscriptionId,
          status: "active",
          OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: new Date(now.getTime() - REMINDER_DEDUPE_MS) } }],
        },
        data: { lastReminderAt: now },
      });
      if (claimed.count === 0) return;
      const plan = await db.reorderPlan.findUnique({
        where: { stripeSubscriptionId: subscriptionId },
        select: { email: true },
      });
      const at = invoice.next_payment_attempt ?? invoice.period_end;
      if (plan) {
        await mailOrLog(`reminder ${subscriptionId}`, () =>
          sendPlanEmail(plan.email, "reminder", {
            renewsAt: typeof at === "number" ? new Date(at * 1000) : null,
            amountCents: invoice.amount_due ?? null,
          }),
        );
      }
      return;
    }

    case "customer.subscription.updated": {
      await syncPlanFromSubscription(event.data.object as Stripe.Subscription);
      return;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const cancelled = await cancelPlanForSubscription(sub.id);
      if (cancelled) {
        const plan = await db.reorderPlan.findUnique({
          where: { stripeSubscriptionId: sub.id },
          select: { email: true },
        });
        if (plan) await mailOrLog(`cancelled ${sub.id}`, () => sendPlanEmail(plan.email, "cancelled", {}));
      }
      return;
    }

    default:
      return;
  }
}
