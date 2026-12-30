# Quarterly reorder: real recurring billing (PLAN)

Phase 2 of spec-driven-development (how). Status: **draft for owner review**. Nothing is built.
Defaults D1 to D5 in SPEC.md were accepted by the owner on 2026-12-30. Constitution checked: this touches no
product art, claims, price, or SKU structure (prices stay exactly as the cart computes them).
Surface class (scrollcraft): `/account` plan card and the manage button are OPERATIONAL, restraint only; no new
visual design, reuse the existing account styling.

## Evidence tiers

- **Verified (read in this repo):** checkout builds `mode: "payment"` with inline `price_data`; the webhook handles
  `checkout.session.completed/expired`, `payment_intent.payment_failed`, `charge.refunded`, disputes; `markOrderPaid`
  reads `session.payment_intent` and `session.amount_total`; `Order` is whole-dollar with cents columns for the
  paid amount; Stripe SDK is 22.5.0 (API `2026-07-29.dahlia`) and its types expose `pause_collection`, `trial_end`,
  `Invoice.billing_reason`, `Invoice.payments`, `Invoice.parent.subscription_details`, `TestHelpers.TestClocks`.
- **Inferred (must be proven by task T0 before anything is built on it):** see "Assumptions to prove".
- **Unknown:** the exact Stripe retry and renewal-email dashboard settings on the owner's account.

## Approach in one paragraph

Stripe owns the schedule. When a bag has at least one quarterly reorder line, checkout creates the Stripe Checkout
Session in `subscription` mode: reorder lines become recurring prices (every 90 days), everything else stays a
one-time line on the same first invoice. The first delivery is paid at checkout as today. A new `ReorderPlan` row
links the Stripe subscription to the originating order. The plan is created **held** (collection paused); when the
owner marks the originating order shipped in `/admin/orders`, the plan is released and the first renewal is set
to 90 days after that dispatch. Each paid renewal invoice arrives by webhook and becomes a normal paid `Order`,
created once. Customers manage the plan in the Stripe Customer Portal, opened from `/account`.

## 1. Data model (additive migration, owner go required before production)

```prisma
model ReorderPlan {
  id                   String    @id @default(cuid())
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt
  customerId           String?
  customer             Customer? @relation(fields: [customerId], references: [id], onDelete: SetNull)
  email                String
  stripeCustomerId     String
  stripeSubscriptionId String    @unique
  originOrderId        String    @unique
  originOrder          Order     @relation("PlanOrigin", fields: [originOrderId], references: [id])
  // held | active | paused | past_due | cancelled
  status               String    @default("held")
  nextRenewalAt        DateTime?
  releasedAt           DateTime?
  cancelledAt          DateTime?
  lastReminderAt       DateTime?
  renewals             Order[]   @relation("PlanRenewals")
  @@index([customerId])
  @@index([status])
}

// Order gains three nullable or defaulted columns:
//   planId            String?   (renewal orders point at their plan)
//   renewalInvoiceId  String?   @unique   (the idempotency key: one order per Stripe invoice)
//   isRenewal         Boolean   @default(false)
```

All additions are nullable or defaulted, so the currently deployed code keeps working with the new columns in
place. That fixes the rollout order: **migration first, then merge** (section 8).

Locked price: the recurring amount lives on the Stripe subscription item, created from the cart's `unitPrice` at
checkout. A later catalog change cannot reprice it (R2). Renewal order items are copied from the origin order's
`mode = subscription` items, which carry the same locked `unitPrice`.

## 2. Checkout (`app/api/checkout/route.ts`)

- `hasReorder = cart.lines.some(l => l.mode === "subscription")`.
- No reorder line: unchanged (`mode: "payment"`, `payment_intent_data`). Nothing in the one-time path moves.
- Reorder line present: `mode: "subscription"`.
  - `subscription` lines: `price_data { currency, unit_amount, tax_behavior: "exclusive", recurring: { interval: "day", interval_count: 90 }, product_data }`.
  - all other lines: the same one-time `price_data` as today (Stripe allows one-time lines on a subscription-mode
    session; they are charged on the first invoice only).
  - `subscription_data: { metadata: { orderId } }` replaces `payment_intent_data` (not allowed in this mode).
  - `custom_text.submit.message`: one sentence at the pay button, e.g. "Quarterly reorder renews every 90 days
    after your first delivery ships, at the price shown, until you cancel." This puts the term at the point of
    purchase on Stripe's own page, beside the checkbox already recorded as `termsAcceptedAt/termsVersion`.
  - The same `automatic_tax` attempt and the same logged no-tax fallback (the fallback must also be subscription
    mode, so both calls share `sessionBase`).
  - Idempotency keys keep the existing pattern (`checkout-session-${order.id}`).
- The fingerprint reuse logic is unchanged (mode is derived from the lines it already hashes).

## 3. Settling the first payment (`lib/order-payment.ts`)

`markOrderPaid` reads `session.payment_intent`, which is `null` in subscription mode (the charge sits on the
first invoice). Change: when `session.mode === "subscription"`, resolve the PaymentIntent id from the invoice
(`session.invoice`, retrieved with its payments), so refunds and disputes still match `stripePaymentIntentId`.
Then, once, on the paid transition:

1. Create the `ReorderPlan` (`status: "held"`, ids from the session), guarded by the unique `originOrderId` so a
   replay is a no-op.
2. Pause collection on the Stripe subscription: `pause_collection: { behavior: "void" }`, idempotency key
   `plan-hold-${subscriptionId}`. Between signup and dispatch no invoice can be collected, so a late dispatch can
   never charge a second delivery early.
3. A failure in step 2 is logged `[alert] plan.hold_failed` and surfaces in the admin plans list as "needs hold";
   it never fails the payment path. `settleCheckoutSession` stays safe to call from both the webhook and the
   order page.

## 4. Release at dispatch (D1)

The existing admin route that applies `planOrderUpdate` (fulfilment to `shipped`, `shippedAt` set) calls
`releasePlansForOrder(orderId)` after the conditional update succeeds:

- `status: "held"` plans for that origin order only.
- Stripe: `subscriptions.update(id, { pause_collection: "", trial_end: shippedAt + 90 days, proration_behavior: "none" })`,
  idempotency key `plan-release-${planId}`. The first renewal is therefore 90 days after dispatch.
- DB: `status: "active"`, `releasedAt`, `nextRenewalAt`, by a conditional `updateMany` (two clicks cannot both win).
- If Stripe fails, the shipment still saves; the failure is logged `[alert] plan.release_failed` and the plan stays
  `held`, visible in `/admin/plans` with a retry button that calls the same function (idempotent).

## 5. Webhook (`app/api/webhooks/stripe/route.ts`), new events

Subscribe the endpoint to: `invoice.paid`, `invoice.payment_failed`, `invoice.upcoming`,
`customer.subscription.updated`, `customer.subscription.deleted` (owner step in the Stripe dashboard, test mode).
Existing handlers are untouched. All new handlers return 500 on a database error so Stripe retries, as today.

| Event | Handling | Idempotency |
|-------|----------|-------------|
| `invoice.paid`, `billing_reason = subscription_cycle` | `createRenewalOrder`: paid `Order`, `isRenewal`, `planId`, items copied from origin, address from the Stripe customer else origin, `amountPaidCents`/`taxCents`/PaymentIntent from the invoice, then the renewal email. Amount cross-checked against locked items; mismatch logs `[alert] renewal.amount_mismatch` and never blocks. Updates `nextRenewalAt`. | unique `renewalInvoiceId`; a duplicate insert is caught and treated as already done; email only on the first insert |
| `invoice.paid`, `billing_reason = subscription_create` | ignored (the first payment is settled by `checkout.session.completed`) | n/a |
| `invoice.payment_failed`, cycle invoice | plan `past_due`; failed-payment email on `attempt_count === 1` only; no order created | state guard + attempt count |
| `invoice.upcoming` | reminder email with date, amount, how to cancel (D3: 7 days, a Stripe billing setting) | `lastReminderAt` within 3 days skips |
| `customer.subscription.updated` | sync `status`, pause, `nextRenewalAt` (from the item's `current_period_end`) | pure overwrite from Stripe state |
| `customer.subscription.deleted` | plan `cancelled`, `cancelledAt`; one short confirmation email | conditional `updateMany` on non-cancelled |

A renewal order is never created unpaid (R6): only `invoice.paid` creates one.

## 6. Self-service (D2)

- `POST /api/account/billing-portal`: requires the customer session cookie; finds the caller's plan by
  `customerId` (the same email-link rule the orders list already uses); creates `stripe.billingPortal.sessions.create`
  with `customer` taken **server-side from the plan**, never from the request (no IDOR); returns the URL;
  `return_url` is `/account`. Rate limited like other account routes.
- Portal configuration is created once by `scripts/stripe-portal-config.ts` through the API (test key only, the
  script refuses an `sk_live` key): cancel immediately, update payment method, invoice history; plan switching off.
  Pause and skip are not offered in the portal; they are a possible later custom page (out of scope, per D2).
- `/account`: replaces the static "Reorder Care" copy with a plan card for customers who have a plan: status in
  plain words, next renewal date (or "Starts after your first delivery ships" while held), amount, and a
  "Manage plan" button. Customers with no plan see nothing new. The mailto line stays as a fallback.

## 7. Admin and support

- `/admin/orders`: a "Renewal" badge on `isRenewal` orders.
- `/admin/plans` (read, plus the release retry action): plans grouped by state, with "held and origin shipped"
  and "needs hold" flagged. Access follows the existing admin RBAC pattern (read for all roles, release/retry for
  the roles that may ship).
- `claudedocs/runbooks/quarterly-billing.md` (support-readiness, tier 2): customer charged after cancelling;
  renewal failed; refund request on a renewal (the guarantee is first-order only); replay a webhook; a plan stuck
  held; how to read a plan against Stripe.

## 8. Rollout order (this order is the safety)

1. Branch work, tests, spike results (T0) recorded. No production effect.
2. Owner steps in the Stripe dashboard, **test mode**: add the five webhook events; set upcoming-renewal
   reminders to 7 days; Smart Retries on with "cancel the subscription after the last retry" at about 3 weeks (D4).
   These are settings the API cannot set; exact click path will be given.
3. **Drift diff of the production schema, then owner's explicit go**, then `prisma migrate deploy` on production
   (additive only). Never the Hostinger connector's replace-environment-variables; no env var change is needed.
4. Merge the PR when CI is green (protected `main`), Hostinger deploys; check `/api/health` `uptimeSeconds` so a
   stale process is not mistaken for the new build.
5. Verify live in test mode with Stripe's test card in the Stripe-hosted page by the owner (I never enter card
   details), then the test clock scenario from section 9 against the same test account.
6. Live-mode cut-over is a separate, later, explicit step.

## 9. Test and converge plan

- Vitest, mocked Stripe (the existing `tests/order-payment.test.ts` pattern): checkout builds recurring plus
  one-time lines for a mixed bag and a plain payment session for a bag with no reorder line; first-payment settle
  creates exactly one held plan and one hold call on replay; renewal invoice creates one order, second delivery of
  the same event creates none and sends no second email; payment failed sets `past_due`, no order; subscription
  deleted cancels once; portal route rejects anonymous and cannot reach another customer's plan; release is
  idempotent and a Stripe failure leaves the plan held; `sk_live` guard in the scripts.
- `scripts/billing-scenario.ts` against real Stripe **test mode** with a test clock: sign up, ship (release),
  advance 90 days (one renewal order and a reminder), advance 90 more, cancel before the third (no charge),
  failing card (retries, email, plan ends), webhook replay. Output recorded in CONVERGE.md with honest gaps.
- Standing gates before ship: predeploy-security-audit (webhook, portal IDOR, idempotency),
  deploy-readiness-checklist (stale-process check), support-readiness runbook, `verification-before-completion`.

## Assumptions to prove in T0 (a one-hour spike on a Stripe test clock, before any production code)

1. Checkout `mode: "subscription"` accepts the mixed recurring and one-time `price_data` lines with
   `tax_behavior: "exclusive"` and `automatic_tax`, and its submit message renders.
2. `pause_collection: { behavior: "void" }` right after checkout, then an update with `pause_collection: ""` and
   `trial_end` set, produces the next invoice exactly at `trial_end`, with `billing_reason = subscription_cycle`,
   without an invoice or charge at the update itself. **If this fails, the fallback is a Subscription Schedule
   with the first phase held; the data model above does not change.**
3. The PaymentIntent id is reachable from the first invoice and from each renewal invoice in API `2026-07-29.dahlia`.
4. `invoice.upcoming` fires with a usable amount and date at the dashboard's 7-day setting.
5. The portal configuration can cancel immediately and show invoices with the options above.
6. Automatic tax is applied on renewal invoices (the subscription inherits it from the session).

Any assumption that fails changes this plan before it changes code, and is reported to the owner.

## Honest limits

- Stripe tax registration is an account setting; the code stays ready and logs the no-tax fallback, as today.
- Skip and pause are not in the first release (portal does not offer them under D2).
- Existing test-mode reorder orders have no subscription and are not retro-billed (stated in SPEC).
- Counsel should still read the renewal and refund wording, and confirm the legal minimum for reminder lead time.
