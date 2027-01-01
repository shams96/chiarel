# Quarterly reorder: real recurring billing (SPEC)

Phase 1 of spec-driven-development (what and why, not how). Status: **draft for owner review**. Nothing is built.
Surface class (scrollcraft): checkout and account are REGULATED/OPERATIONAL, restraint only, no motion on prices.

## Problem

The site sells a "Quarterly reorder · every 90 days" plan, and the checkout, product page, Terms and account page
all say it renews. It does not. `app/api/checkout/route.ts` creates a Stripe Checkout Session with
`mode: "payment"` for every line, so a reorder customer pays once and nothing ever bills again. Three surfaces
promise a renewal that the code does not perform (see `claudedocs/commerce/CHIAREL_COMMERCE_AUDIT.md`, finding 1).
Launching like this is a consumer-protection and chargeback risk in the other direction too: the first honest
renewal would be an unannounced charge.

## Goal (what "solved" looks like)

1. A customer who chooses the quarterly reorder is charged the delivery price now and again every 90 days,
   automatically, until they cancel. Stripe holds the schedule.
2. Each paid renewal produces an order the House can fulfil (items, shipping address, amount, tax) and a
   confirmation email, exactly like a first order.
3. The customer can see the next renewal date and can pause, skip or cancel without writing to us, and a
   cancellation made before a renewal is charged stops that renewal.
4. A failed renewal is retried, the customer is told, and after the retry window the plan ends. Nobody is
   charged silently, twice, or after cancelling.
5. The words on the site (Terms, checkout notice, refund policy, FAQ, order email) match what the system does.

## Users and flows

- **Reorder customer, first order:** checks out with one or more quarterly reorder lines (alone or mixed with
  one-time and 90-day-plan lines), pays once through Stripe Checkout, sees the next renewal date on the order page.
- **Reorder customer, renewal:** gets a reminder email before the charge, is charged, gets a receipt and an order
  confirmation; fulfilment sees a new paid order.
- **Reorder customer, managing:** from `/account` (already email-code sign-in) opens a manage page to pause, skip,
  cancel, update the card or the shipping address.
- **Operator (owner):** sees renewal orders in `/admin/orders` flagged as renewals, and can see failed, paused and
  cancelled plans.

## Requirements

R1. Only lines in mode `subscription` renew. `ninetyDay` (paid once) and `oneTime` never renew.
R2. The renewal price is the price shown and paid at checkout, locked for the life of the plan. A later catalog
    change does not reprice an existing plan.
R3. Interval is exactly 90 days from the first delivery cycle start (see Open decision D1).
R4. Each renewal creates an `Order` (status paid, linked to the customer, `renewalOf`/subscription reference,
    items copied from the plan, shipping address from the plan) idempotently: a replayed webhook never makes a
    second order or a second email.
R5. Cancel, pause and skip are self-service and take effect before the next charge when requested before it.
R6. Failed payment: automatic retries, customer email, plan ends after the retry window; the order for that
    cycle is never created unpaid.
R7. Reminder email a fixed number of days before each renewal (default 7, owner can change), stating date,
    amount and how to cancel. Required by the plan's own Terms and by card-network and state auto-renewal rules
    (counsel to confirm the exact rule).
R8. Shipping stays complimentary; tax stays Stripe automatic tax with the existing silent no-tax fallback
    logged as `[alert]`.
R9. Terms, checkout notice, refund policy, FAQ and order email are updated in the same change, and the refund
    policy version date is bumped (`REFUND_POLICY_VERSION`).
R10. Stripe test mode only until launch (production key is a test key today). Switching to live keys is a
    separate, explicit step in hPanel, never via the Hostinger connector's replace-environment-variables.
R11. No card data touches our server (Stripe Checkout and the Stripe-hosted portal only).
R12. Everything new is covered by tests, including webhook replay, double delivery, cancel-before-charge,
    payment failure, and a mixed cart.

## Out of scope

- Monthly or other cadences, plan switching between quarterly and one-time after purchase.
- Discount codes, loyalty tiers, any new discount or "% off" copy (owner decisions stand).
- Samples (not promised until INCI and sample filling are settled).
- Live-mode Stripe cut-over, carrier integration, automated fulfilment.
- A new customer-facing visual design; the manage page reuses the account page's existing styling.

## Constraints from the current system

- Pre-order only, no ship date stated publicly (owner decision). Renewals must not start counting from a
  dispatch that has not happened.
- Orders are whole-dollar integers; tax comes back from Stripe, so the paid amount is `amountPaidCents`.
- The cart is mixed-mode today; Stripe Checkout supports recurring and one-time items in one session.
- `main` is protected; production schema has drifted twice, so any migration needs a drift diff and the owner's
  go before `migrate deploy` (migrations are manual on production).
- Existing test-mode orders with mode `subscription` were charged once and have no Stripe subscription; they stay
  as they are and are not retro-billed.

## Open decisions (defaults proposed; owner to confirm or change)

| # | Decision | Proposed default | Why |
|---|----------|------------------|-----|
| D1 | When does the first renewal fall, given pre-order and no ship date? | Charge at checkout as today; **hold renewals** (Stripe `pause_collection`) until the owner marks the launch/dispatch date, then resume with the first renewal 90 days after dispatch. | The 90 days are a supply window; counting from an unshipped order would bill a customer for a second bottle set before the first arrives. |
| D2 | Customer self-service: Stripe-hosted portal or a custom pause/skip/cancel UI? | Stripe Customer Portal first (cancel, update card, see invoices), linked from `/account`. Skip and pause added on our page only if the portal cannot. | Smallest surface, Stripe owns the card and compliance parts. Custom UI is a later iteration. |
| D3 | Reminder lead time | 7 days before each renewal | Enough time to cancel; counsel to confirm any legal minimum. |
| D4 | Retry window for a failed renewal | Stripe Smart Retries for about 3 weeks, then cancel the plan | Standard dunning; owner can shorten. |
| D5 | Renewal fulfilment trigger | Every paid renewal becomes a normal paid `Order`; the owner ships from `/admin/orders` as today | No new fulfilment system. |

## Risks

- Charging without a clear, accepted renewal term is the main legal exposure: the checkout must show the cadence,
  amount and cancel route at the point of purchase (the notice exists; it must also be recorded on the order).
- Webhook ordering and replay on Hostinger (the old Node process can keep serving after a deploy, check
  `/api/health` uptime). Idempotency keys on every Stripe write and a unique key per invoice on `Order`.
- Price drift between JSON and the database (known, audit S2): the plan locks the amount in Stripe at creation,
  so drift cannot change an existing plan, but a new plan still charges whatever the cart computed.

## How we will know it works (converge)

Scenario tests on a Stripe test clock: sign up, advance 90 days (renewal order created once, email sent), advance
again, cancel before the third (no charge), fail a card (retries, email, plan ends), mixed cart (one-time part
charged once, reorder part renews), webhook replay (no duplicates). Plus a manual test-mode run end to end through
Stripe Checkout, the portal and `/admin/orders`. Honest gaps will be named at converge.

## Support readiness (runbook, written with the feature)

Tier 2 (assisted triage): an admin view of plans by state, a runbook for "customer was charged and cancelled",
"renewal failed", "customer wants a refund on a renewal" (the guarantee is first-order only), and "replay a
webhook". Tier 1 automated actions are limited to Stripe's own retries and our reminder emails.
