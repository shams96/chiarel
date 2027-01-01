// T13 converge scenario (claudedocs/specs/quarterly-billing/): drives OUR plan, release, renewal and
// webhook-handler code against a real Stripe TEST CLOCK and the LOCAL database.
//   npx dotenv -e .env.local -- tsx scripts/billing-scenario.ts
// Refuses to run unless the Stripe key is sk_test_ and the database is on localhost.
// Not run in CI (needs network and a Stripe test account); results go in CONVERGE.md.
import type Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY ?? "";
const dbUrl = process.env.DATABASE_URL ?? "";
if (!key.startsWith("sk_test_")) throw new Error("Refusing to run: STRIPE_SECRET_KEY must be a sk_test_ key.");
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl)) throw new Error("Refusing to run: DATABASE_URL must be a local database.");

const DAY = 86400;
const realConsoleError = console.error;
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
};

async function main() {
  const { db } = await import("../lib/db");
  const { stripe } = await import("../lib/stripe");
  const { ensurePlanForSession, releasePlansForOrder } = await import("../lib/billing/plan");
  const { handleBillingEvent } = await import("../lib/billing/webhook");

  const alerts: string[] = [];
  const realError = realConsoleError;
  console.error = (...a: unknown[]) => {
    const line = a.map(String).join(" ");
    if (line.includes("[alert]")) alerts.push(line);
    // Mail is not configured in this script; those failures are expected and not the subject.
  };

  const product = await db.product.findFirst({ select: { slug: true } });
  if (!product) throw new Error("No Product rows in the local database. Run `npm run db:seed` first.");

  const t0 = Math.floor(Date.now() / 1000);
  const clock = await stripe.testHelpers.testClocks.create({ frozen_time: t0, name: "chiarel-billing-scenario" });
  const advance = async (to: number) => {
    await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: to });
    for (let i = 0; i < 240; i++) {
      if ((await stripe.testHelpers.testClocks.retrieve(clock.id)).status === "ready") return;
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error("clock did not become ready");
  };
  const reorderProduct = (await stripe.products.create({ name: "Scenario reorder" })).id;
  const oneTimeProduct = (await stripe.products.create({ name: "Scenario one-time" })).id;
  const created: { customers: string[]; orderIds: string[] } = { customers: [], orderIds: [] };

  // A customer, a subscription exactly as Checkout leaves it, and the paid origin order.
  async function signUp(label: string) {
    const customer = await stripe.customers.create({
      email: `scenario-${label}-${t0}@example.com`,
      name: `Scenario ${label}`,
      address: { line1: "1 Test St", city: "Seattle", state: "WA", postal_code: "98101", country: "US" },
      test_clock: clock.id,
    });
    created.customers.push(customer.id);
    const pm = await stripe.paymentMethods.attach("pm_card_visa", { customer: customer.id });
    await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: pm.id } });
    const sub = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 45300, tax_behavior: "exclusive",
        recurring: { interval: "day", interval_count: 90 }, product: reorderProduct } }],
      add_invoice_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 18900, tax_behavior: "exclusive", product: oneTimeProduct } }],
    });
    const order = await db.order.create({
      data: {
        email: customer.email!, firstName: "Scenario", lastName: label, address: "1 Test St", city: "Seattle",
        country: "US", state: "WA", zip: "98101", subtotal: 642, savings: 0, shipping: 0, total: 642, status: "paid",
        paidAt: new Date(), termsAcceptedAt: new Date(), termsVersion: "scenario",
        items: { create: [
          { productSlug: product!.slug, mode: "subscription", qty: 1, unitPrice: 453 },
          { productSlug: product!.slug, mode: "oneTime", qty: 1, unitPrice: 189 },
        ] },
      },
    });
    created.orderIds.push(order.id);
    const session = { id: `cs_${label}`, mode: "subscription", subscription: sub.id, customer: customer.id, invoice: sub.latest_invoice } as unknown as Stripe.Checkout.Session;
    return { customer, pm, sub, order, session };
  }

  try {
    const A = await signUp("A");
    const B = await signUp("B");

    // 1. First payment settles into a held plan with collection paused.
    const planA = await ensurePlanForSession(A.order.id, A.session);
    const planB = await ensurePlanForSession(B.order.id, B.session);
    check("first payment creates a held plan", planA?.created === true && planA.plan.status === "held", planA);
    check("collection is paused in Stripe while held", (await stripe.subscriptions.retrieve(A.sub.id)).pause_collection?.behavior === "void");

    // 2. Replay: no second plan, hold stays.
    await ensurePlanForSession(A.order.id, A.session);
    check("a replayed settle makes no second plan", (await db.reorderPlan.count({ where: { originOrderId: A.order.id } })) === 1);

    // 3. Day 40: still held, no charge at signup + 90 would have happened later; ship now.
    const shipDay = t0 + 40 * DAY;
    await advance(shipDay);
    check("held plan has no cycle invoice before dispatch", (await stripe.invoices.list({ subscription: A.sub.id, limit: 20 })).data.every((i) => i.billing_reason !== "subscription_cycle"));
    const shippedAt = new Date(shipDay * 1000);
    for (const o of [A.order, B.order]) {
      await db.order.update({ where: { id: o.id }, data: { fulfilmentStatus: "shipped", shippedAt } });
    }
    const relA = await releasePlansForOrder(A.order.id, shippedAt);
    const relB = await releasePlansForOrder(B.order.id, shippedAt);
    const renewAt = shipDay + 90 * DAY;
    const dbA = await db.reorderPlan.findUniqueOrThrow({ where: { originOrderId: A.order.id } });
    check("shipping releases the plan; first renewal is exactly 90 days after dispatch", relA[0]?.released === true && dbA.status === "active" && dbA.nextRenewalAt?.getTime() === renewAt * 1000, { relA, dbA });
    check("a second release does nothing", (await releasePlansForOrder(A.order.id, shippedAt)).length === 0);
    check("B released too", relB[0]?.released === true);

    // B's card now fails.
    const bad = await stripe.paymentMethods.attach("pm_card_chargeCustomerFail", { customer: B.customer.id });
    await stripe.customers.update(B.customer.id, { invoice_settings: { default_payment_method: bad.id } });
    await stripe.subscriptions.update(B.sub.id, { default_payment_method: bad.id });

    // 4. One day before renewal: nothing charged.
    await advance(renewAt - DAY);
    check("no renewal invoice the day before", (await stripe.invoices.list({ subscription: A.sub.id, limit: 20 })).data.every((i) => i.billing_reason !== "subscription_cycle"));

    // 5. Renewal day.
    await advance(renewAt + DAY);
    const invoicesA = (await stripe.invoices.list({ subscription: A.sub.id, limit: 20 })).data;
    const cycleA = invoicesA.find((i) => i.billing_reason === "subscription_cycle");
    check("renewal invoice paid at the locked $453.00", cycleA?.status === "paid" && cycleA.amount_paid === 45300, cycleA && { s: cycleA.status, p: cycleA.amount_paid });
    const paidEvent = { id: "evt_scn_1", type: "invoice.paid", data: { object: cycleA } } as unknown as Stripe.Event;
    await handleBillingEvent(paidEvent);
    await handleBillingEvent(paidEvent); // webhook replay
    const renewals = await db.order.findMany({ where: { planId: dbA.id, isRenewal: true }, include: { items: true } });
    check("one renewal order despite a replayed webhook", renewals.length === 1, renewals.length);
    check("renewal order is paid, at the locked price, reorder line only",
      renewals[0]?.status === "paid" && renewals[0].total === 453 && renewals[0].items.length === 1 && renewals[0].items[0].mode === "subscription" && renewals[0].amountPaidCents === 45300,
      renewals[0]);
    check("renewal carries the PaymentIntent (refunds and disputes can match it)", Boolean(renewals[0]?.stripePaymentIntentId), renewals[0]?.stripePaymentIntentId);
    const afterA = await db.reorderPlan.findUniqueOrThrow({ where: { id: dbA.id } });
    check("next renewal moves 90 days on", Math.abs((afterA.nextRenewalAt?.getTime() ?? 0) / 1000 - (renewAt + 90 * DAY)) < 2 * DAY, afterA.nextRenewalAt);

    // 6. B's failed payment.
    const invoicesB = (await stripe.invoices.list({ subscription: B.sub.id, limit: 20 })).data;
    const cycleB = invoicesB.find((i) => i.billing_reason === "subscription_cycle");
    check("B's renewal invoice was not paid", cycleB !== undefined && cycleB.status !== "paid", cycleB && cycleB.status);
    if (cycleB) {
      const failedEvent = { id: "evt_scn_2", type: "invoice.payment_failed", data: { object: { ...cycleB, attempt_count: Math.max(1, cycleB.attempt_count ?? 1) } } } as unknown as Stripe.Event;
      await handleBillingEvent(failedEvent);
    }
    const planBNow = await db.reorderPlan.findUniqueOrThrow({ where: { originOrderId: B.order.id } });
    check("failed payment marks the plan past due and creates no order", planBNow.status === "past_due" && (await db.order.count({ where: { planId: planBNow.id, isRenewal: true } })) === 0, planBNow.status);

    // 7. A cancels before the third charge.
    const canceled = await stripe.subscriptions.cancel(A.sub.id);
    await handleBillingEvent({ id: "evt_scn_3", type: "customer.subscription.deleted", data: { object: canceled } } as unknown as Stripe.Event);
    const cancelledA = await db.reorderPlan.findUniqueOrThrow({ where: { id: dbA.id } });
    check("cancelling marks the plan cancelled", cancelledA.status === "cancelled", cancelledA.status);
    const before = (await stripe.invoices.list({ subscription: A.sub.id, limit: 20 })).data.length;
    await advance(renewAt + 92 * DAY); // just past the third charge date (renewAt + 90 days)
    const afterCancel = (await stripe.invoices.list({ subscription: A.sub.id, limit: 20 })).data.length;
    check("no charge after cancelling", afterCancel === before, { before, afterCancel });
    await handleBillingEvent({ id: "evt_scn_3", type: "customer.subscription.deleted", data: { object: canceled } } as unknown as Stripe.Event);
    check("an update arriving after cancel cannot revive the plan",
      (await db.reorderPlan.findUniqueOrThrow({ where: { id: dbA.id } })).status === "cancelled");

    check("no unexpected [alert] was raised", alerts.length === 0, alerts);
    console.error = realError;
  } finally {
    await stripe.testHelpers.testClocks.del(clock.id).catch(() => {});
    // Local scenario rows only.
    await db.reorderPlan.deleteMany({ where: { originOrderId: { in: created.orderIds } } });
    await db.order.deleteMany({ where: { OR: [{ id: { in: created.orderIds } }, { email: { startsWith: "scenario-" } }] } });
  }
  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  realConsoleError(err);
  process.exit(1);
});
