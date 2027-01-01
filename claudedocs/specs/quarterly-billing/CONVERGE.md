# Quarterly reorder billing: converge against the SPEC

Phase 5 of spec-driven-development: the shipped branch checked against SPEC.md (not against the plan).
Branch `feat/quarterly-billing`. Nothing here is on production. Stripe **test mode** only.

## Evidence

- Unit and route tests: 83 files, 1032 tests (billing: plan, renewal, webhook dispatch, portal IDOR, admin plans, checkout
  subscription lines, email wording). `npx tsc --noEmit` clean.
- `scripts/billing-spike.mjs` (T0, SPIKE.md): the Stripe behaviours the design rests on, on a test clock.
- `scripts/billing-scenario.ts` (T13): our real plan, release, renewal and webhook code against a Stripe test clock and the
  local database, 19 checks, all pass: held plan with collection paused; replayed settle makes one plan; release sets the first
  renewal exactly 90 days after dispatch; no charge the day before; renewal invoice paid at the locked $453.00; a replayed
  `invoice.paid` makes one order carrying the PaymentIntent; failed card marks the plan past due with no order; cancelling stops
  billing; a late update cannot revive a cancelled plan; no unexpected `[alert]`.
- Security pass (predeploy-security-audit, read and grep based): no secrets or `console.log` in new code; every new admin route is
  wrapped in `withRole`; the portal route derives the Stripe customer from the signed-in session's own plan (tested: another
  customer's plan is unreachable whatever the body says); amounts are read from Stripe, never from a client; every Stripe write
  carries an idempotency key; webhook signature verification is unchanged.

## Requirement by requirement

| R | Requirement | Status |
|---|-------------|--------|
| R1 | Only reorder lines renew | **Met** (checkout test: mixed bag renews one line; renewal copies reorder lines only) |
| R2 | Price locked for the life of the plan | **Met** (price lives on the Stripe subscription item; scenario renewed at the locked $453.00) |
| R3 | 90-day interval | **Met** (recurring `day` x 90; first renewal 90 days after dispatch, verified to the second) |
| R4 | Renewal creates one paid Order, idempotent | **Met** (unique `renewalInvoiceId`; replay test and scenario) |
| R5 | Self-service cancel, pause, skip | **Partly met.** Cancel and card update: Stripe portal from `/account`, effective before the next charge (scenario). **Pause and skip are manual** (owner via Stripe Dashboard, runbook). Agreed in D2, stated in Terms and FAQ |
| R6 | Failed payment retried, customer told, plan ends, no unpaid order | **Met in code and scenario** for the handler (past due, no order, email on the first attempt). The retry schedule and "cancel after the last retry" are Stripe dashboard settings (gate G1), **not yet set** |
| R7 | Reminder email before each renewal | **Built, not observed.** The `invoice.upcoming` handler and email are tested with synthetic events; Stripe emitting the event 7 days ahead depends on the dashboard setting (G1). The event itself was not fired in this work |
| R8 | Shipping and tax unchanged | **Met** (no shipping line; same automatic-tax attempt and logged fallback in subscription mode, tested). Renewals carry **no tax** until the Stripe account has a head office address and registrations (account step, same as today's checkout) |
| R9 | Copy and policy version updated | **Met** (Terms, checkout notice, Stripe pay-button message, FAQ, purchase notice, refund policy, order email; `REFUND_POLICY_VERSION` now December 30, 2026). Footer untouched. Counsel has not read it |
| R10 | Test mode only | **Met** (both scripts refuse a non-test key; the scenario also refuses a non-local database) |
| R11 | No card data on our server | **Met** (Stripe Checkout and the Stripe-hosted portal only) |
| R12 | Tests incl. replay, cancel-before-charge, failure, mixed cart | **Met** |

## Honest gaps and known limitations

1. **Not run through a real Stripe Checkout page.** A subscription session cannot be completed without a card; creation of the
   mixed recurring and one-time session was verified against Stripe, completion is gate G3 (owner enters a test card on Stripe's page).
2. **Dashboard settings not done (G1):** webhook events (`invoice.paid`, `invoice.payment_failed`, `invoice.upcoming`,
   `customer.subscription.updated`, `customer.subscription.deleted`), upcoming-renewal reminder days, Smart Retries and
   cancel-after-last-retry. Until set, renewals will not create orders and no reminder or retry policy applies.
3. **Production migration not applied (G2):** `20261230000000_reorder_plan` is additive; applied to the local database only. Needs the
   drift diff and the owner's go before merge, otherwise the deployed webhook and checkout would hit missing columns.
4. **Held-plan hold failure is not shown in `/admin/plans`.** A failed hold is logged `[alert] plan.ensure_failed` and repaired by the
   webhook redelivery, but there is no DB flag to list (the PLAN's "needs hold" badge was dropped: it cannot be derived without a
   Stripe call per row).
5. **Customer address changes in the portal** are used by renewals when Stripe holds a line1; the portal allows address and name only.
6. **Counsel review** of renewal wording and the legal minimum for reminder lead time is still open.
7. **Live mode untested.** The production key is a test key today; the live cut-over is a separate step.
8. Existing test-mode reorder orders have no subscription and are not retro-billed (as stated in the SPEC).
