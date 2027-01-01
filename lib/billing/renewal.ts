// A paid renewal invoice becomes a normal paid Order (claudedocs/specs/quarterly-billing/PLAN.md §5).
// One order per Stripe invoice: `renewalInvoiceId` is unique, so a replayed or concurrent
// webhook can never create a second order or a second email.
import type Stripe from "stripe";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { paymentIntentForInvoice } from "@/lib/billing/plan";

export type RenewalResult =
  | { created: true; orderId: string }
  | { created: false; reason: "not_a_renewal" | "no_plan" | "duplicate" };

function idOf(v: string | { id: string } | null | undefined): string | null {
  if (!v) return null;
  return typeof v === "string" ? v : v.id;
}

/** The subscription an invoice belongs to (API 2026-07-29: under `parent`). */
export function subscriptionIdOfInvoice(invoice: Stripe.Invoice): string | null {
  return idOf(invoice.parent?.subscription_details?.subscription as string | { id: string } | null | undefined);
}

function taxCentsOf(invoice: Stripe.Invoice): number {
  return (invoice.total_taxes ?? []).reduce((sum, t) => sum + (t.amount ?? 0), 0);
}

/**
 * Compare what Stripe charged for a renewal with the locked price on the plan. Tax is
 * added by Stripe, so (amount_paid - tax) must equal the locked pre-tax total. Money has
 * already been taken, so a mismatch is logged for a human and never blocks the order.
 */
export function reconcileRenewal(orderId: string, expectedDollars: number, paidCents: number, taxCents: number): string | null {
  const expected = expectedDollars * 100;
  if (paidCents - taxCents === expected) return null;
  return `order ${orderId}: Stripe charged ${paidCents} cents (tax ${taxCents}), locked renewal total is ${expected} cents`;
}

export async function createRenewalOrder(invoice: Stripe.Invoice): Promise<RenewalResult> {
  // subscription_create is settled by checkout; subscription_update is the $0 release invoice.
  if (invoice.billing_reason !== "subscription_cycle") return { created: false, reason: "not_a_renewal" };

  const subscriptionId = subscriptionIdOfInvoice(invoice);
  if (!subscriptionId || !invoice.id) return { created: false, reason: "no_plan" };

  const plan = await db.reorderPlan.findUnique({
    where: { stripeSubscriptionId: subscriptionId },
    include: { originOrder: { include: { items: true } } },
  });
  if (!plan) {
    console.error(`[alert] renewal.no_plan invoice=${invoice.id} subscription=${subscriptionId}`);
    return { created: false, reason: "no_plan" };
  }

  // The locked price: the origin order's reorder lines, exactly as paid at checkout.
  const origin = plan.originOrder;
  const lines = origin.items.filter((i) => i.mode === "subscription");
  const subtotal = lines.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const paidCents = invoice.amount_paid ?? 0;
  const taxCents = taxCentsOf(invoice);
  const intent = await paymentIntentForInvoice(invoice.id);

  // The address Stripe holds now (the customer may have changed it in the portal); the
  // checkout address when it holds none.
  const stripeAddress = invoice.customer_address;
  const useStripe = Boolean(stripeAddress?.line1);
  const periodEnd = invoice.lines?.data?.[0]?.period?.end;

  let orderId: string;
  try {
    const order = await db.order.create({
      data: {
        email: origin.email,
        firstName: origin.firstName,
        lastName: origin.lastName,
        address: useStripe ? stripeAddress!.line1! : origin.address,
        city: useStripe ? (stripeAddress!.city ?? origin.city) : origin.city,
        country: useStripe ? (stripeAddress!.country ?? origin.country) : origin.country,
        state: useStripe ? (stripeAddress!.state ?? null) : origin.state,
        zip: useStripe ? (stripeAddress!.postal_code ?? null) : origin.zip,
        subtotal,
        savings: 0,
        shipping: 0,
        total: subtotal,
        status: "paid",
        paidAt: new Date(),
        amountPaidCents: paidCents,
        taxCents,
        currency: invoice.currency ?? "usd",
        stripePaymentIntentId: intent,
        customerId: plan.customerId,
        planId: plan.id,
        isRenewal: true,
        renewalInvoiceId: invoice.id,
        // The renewal terms accepted at checkout are the evidence for this charge too.
        termsAcceptedAt: origin.termsAcceptedAt,
        termsVersion: origin.termsVersion,
        items: {
          create: lines.map((i) => ({ productSlug: i.productSlug, mode: i.mode, qty: i.qty, unitPrice: i.unitPrice })),
        },
      },
      select: { id: true },
    });
    orderId = order.id;
  } catch (err) {
    // The same invoice delivered twice (or two deliveries racing): the first one won.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { created: false, reason: "duplicate" };
    }
    throw err;
  }

  const mismatch = reconcileRenewal(orderId, subtotal, paidCents, taxCents);
  if (mismatch) console.error(`[alert] renewal.amount_mismatch ${mismatch}`);

  // A successful renewal clears a past-due state, and the covered period's end is the next renewal.
  await db.reorderPlan.updateMany({
    where: { id: plan.id, status: "past_due" },
    data: { status: "active" },
  });
  if (typeof periodEnd === "number") {
    await db.reorderPlan.updateMany({
      where: { id: plan.id, status: { not: "cancelled" } },
      data: { nextRenewalAt: new Date(periodEnd * 1000) },
    });
  }
  return { created: true, orderId };
}
