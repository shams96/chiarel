// T0 spike (claudedocs/specs/quarterly-billing/PLAN.md): proves the Stripe behaviours the
// recurring-billing plan rests on, on a TEST CLOCK in Stripe TEST MODE. Refuses any live key.
// Usage: STRIPE_SECRET_KEY=sk_test_... node scripts/billing-spike.mjs
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY ?? "";
if (!key.startsWith("sk_test_")) {
  console.error("Refusing to run: STRIPE_SECRET_KEY must be a sk_test_ key.");
  process.exit(1);
}
const stripe = new Stripe(key);
const DAY = 86400;
const out = {};
const note = (k, v) => { out[k] = v; console.log(k, JSON.stringify(v)); };

async function advance(clock, to) {
  await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: to });
  for (let i = 0; i < 60; i++) {
    const c = await stripe.testHelpers.testClocks.retrieve(clock.id);
    if (c.status === "ready") return c;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("clock did not become ready");
}

const t0 = Math.floor(Date.now() / 1000);
const clock = await stripe.testHelpers.testClocks.create({ frozen_time: t0, name: "chiarel-billing-spike" });
let customerId;
try {
  const customer = await stripe.customers.create({
    email: "spike@example.com",
    name: "Spike Test",
    address: { line1: "1 Test St", city: "Seattle", state: "WA", postal_code: "98101", country: "US" },
    test_clock: clock.id,
  });
  customerId = customer.id;
  const pm = await stripe.paymentMethods.attach("pm_card_visa", { customer: customer.id });
  await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: pm.id } });

  // Assumption 1: Checkout subscription mode accepts recurring + one-time price_data, tax, custom_text.
  const lines = [
    { quantity: 1, price_data: { currency: "usd", unit_amount: 45300, tax_behavior: "exclusive",
      recurring: { interval: "day", interval_count: 90 }, product_data: { name: "Spike reorder" } } },
    { quantity: 1, price_data: { currency: "usd", unit_amount: 18900, tax_behavior: "exclusive",
      product_data: { name: "Spike one-time" } } },
  ];
  const base = {
    mode: "subscription", customer: undefined, line_items: lines,
    success_url: "https://example.com/ok", cancel_url: "https://example.com/no",
    subscription_data: { metadata: { orderId: "spike" } },
    custom_text: { submit: { message: "Quarterly reorder renews every 90 days after your first delivery ships." } },
  };
  const probe = await stripe.customers.create({ email: "spike-probe@example.com",
    address: { line1: "1 Test St", city: "Seattle", state: "WA", postal_code: "98101", country: "US" } });
  let a1 = {};
  for (const tax of [true, false]) {
    try {
      const s = await stripe.checkout.sessions.create({ ...base, customer: probe.id,
        ...(tax ? { automatic_tax: { enabled: true } } : {}) });
      a1[tax ? "withAutomaticTax" : "withoutTax"] = { ok: true, hasUrl: !!s.url, mode: s.mode };
      await stripe.checkout.sessions.expire(s.id).catch(() => {});
    } catch (e) { a1[tax ? "withAutomaticTax" : "withoutTax"] = { ok: false, error: e.message }; }
  }
  note("A1_checkout_subscription_mixed_lines", a1);
  await stripe.customers.del(probe.id).catch(() => {});

  // Subscription as Checkout would leave it: first invoice = recurring + one-time, paid now.
  let sub;
  let taxOn = false;
  try {
    sub = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 45300, tax_behavior: "exclusive",
        recurring: { interval: "day", interval_count: 90 }, product: (await stripe.products.create({ name: "Spike reorder" })).id } }],
      add_invoice_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 18900, tax_behavior: "exclusive",
        product: (await stripe.products.create({ name: "Spike one-time" })).id } }],
      automatic_tax: { enabled: true },
      metadata: { orderId: "spike" },
    });
    taxOn = true;
  } catch (e) {
    note("A6_automatic_tax_on_subscription", { ok: false, error: e.message });
    sub = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 45300, tax_behavior: "exclusive",
        recurring: { interval: "day", interval_count: 90 }, product: (await stripe.products.create({ name: "Spike reorder" })).id } }],
      add_invoice_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 18900, tax_behavior: "exclusive",
        product: (await stripe.products.create({ name: "Spike one-time" })).id } }],
      metadata: { orderId: "spike" },
    });
  }
  const first = await stripe.invoices.retrieve(sub.latest_invoice, { expand: ["payments"] });
  note("first_invoice", {
    status: first.status, amount_paid: first.amount_paid, billing_reason: first.billing_reason,
    taxes: first.total_taxes, parentType: first.parent?.type,
    payments: first.payments?.data?.map((p) => ({ status: p.status, type: p.payment?.type, pi: p.payment?.payment_intent })),
  });
  note("A3_first_invoice_payment_intent_reachable", !!first.payments?.data?.[0]?.payment?.payment_intent);

  // Plan step 3: hold collection right after checkout.
  await stripe.subscriptions.update(sub.id, { pause_collection: { behavior: "void" } });

  // Day 30: dispatch. Release and set first renewal 90 days after dispatch.
  const dispatchAt = t0 + 30 * DAY;
  await advance(clock, dispatchAt);
  const trialEnd = dispatchAt + 90 * DAY;
  const before = (await stripe.invoices.list({ customer: customer.id, limit: 10 })).data.length;
  const released = await stripe.subscriptions.update(sub.id, {
    pause_collection: "", trial_end: trialEnd, proration_behavior: "none",
  });
  const afterRelease = (await stripe.invoices.list({ customer: customer.id, limit: 10 })).data;
  note("A2_release", {
    status: released.status, pause_collection: released.pause_collection, trial_end: released.trial_end,
    expectedTrialEnd: trialEnd, invoicesBefore: before, invoicesAfterRelease: afterRelease.length,
    itemPeriodEnd: released.items.data[0].current_period_end,
    invoices: afterRelease.map((i) => ({ reason: i.billing_reason, status: i.status, total: i.total, paid: i.amount_paid })),
  });

  // Day 119 (1 day before expected renewal): no new invoice.
  await advance(clock, trialEnd - DAY);
  const day119 = (await stripe.invoices.list({ customer: customer.id, limit: 10 })).data;
  note("A2_no_charge_before_renewal", { invoices: day119.length });

  // Upcoming reminders are a billing setting; capture whether the upcoming invoice previews.
  try {
    const up = await stripe.invoices.createPreview({ customer: customer.id, subscription: sub.id });
    note("A4_upcoming_preview", { amount_due: up.amount_due, taxes: up.total_taxes, period_end: up.period_end });
  } catch (e) { note("A4_upcoming_preview", { error: e.message }); }

  // Day 121: renewal must exist, billing_reason subscription_cycle, paid.
  await advance(clock, trialEnd + DAY);
  const day121 = (await stripe.invoices.list({ customer: customer.id, limit: 10, expand: ["data.payments"] })).data;
  const renewal = day121.find((i) => i.billing_reason === "subscription_cycle");
  note("A2_renewal", renewal ? {
    billing_reason: renewal.billing_reason, status: renewal.status, amount_paid: renewal.amount_paid,
    taxes: renewal.total_taxes, created: renewal.created, expectedAt: trialEnd,
    secondsFromExpected: renewal.created - trialEnd, subscriptionFromParent: renewal.parent?.subscription_details?.subscription,
    pi: renewal.payments?.data?.[0]?.payment?.payment_intent ?? null,
  } : { missing: true, invoices: day121.map((i) => ({ r: i.billing_reason, s: i.status, a: i.amount_paid })) });
  note("A3_renewal_payment_intent_reachable", !!renewal?.payments?.data?.[0]?.payment?.payment_intent);
  note("A6_tax_on_renewal", { automaticTaxRequested: taxOn, taxes: renewal?.total_taxes ?? null });

  // Cancel immediately (portal behaviour) leaves no further invoice.
  await stripe.subscriptions.cancel(sub.id);
  await advance(clock, trialEnd + 100 * DAY);
  const final = (await stripe.invoices.list({ customer: customer.id, limit: 10 })).data;
  note("cancel_stops_billing", { invoicesAfterCancelAndAdvance: final.length, invoicesBefore: day121.length });
} finally {
  await stripe.testHelpers.testClocks.del(clock.id).catch((e) => console.error("clock cleanup failed", e.message));
}
console.log("DONE");
