# Runbook: quarterly reorder billing

Support tier 2 (assisted triage): the system detects and shows; a person decides and acts. Nothing here moves
money automatically except Stripe's own retries and our emails. Written with the feature (support-readiness).
Spec: `claudedocs/specs/quarterly-billing/`. Stripe **test mode** until the live cut-over.

## How it works in one minute

- A bag with a reorder line is a Stripe subscription. The first delivery is paid at checkout.
- The plan is **held** (Stripe collection paused) until the first order is marked **shipped** in `/admin/orders`.
  Shipping starts the clock: the first renewal is exactly 90 days after that dispatch, then every 90 days.
- Each paid renewal arrives by webhook and becomes a normal paid order (badge "renewal" in `/admin/orders`).
  Ship it like any order.
- State of every plan: `/admin/plans` (Admin and Member). Customers manage theirs from `/account` (Stripe portal).
- Logs carry stable `[alert]` prefixes. Search for them first.

| `[alert]` line | Meaning | Action |
|----------------|---------|--------|
| `plan.release_failed` | Order shipped but Stripe refused to start the clock; plan stays held | `/admin/plans` shows a red banner; press **Release** on the row. If it fails again, see "Plan stuck held" |
| `plan.ensure_failed` | Order paid but the plan record or the hold failed | Stripe redelivers the webhook and repairs it. If it persists, see "Plan stuck held" |
| `renewal.no_plan` | A renewal invoice arrived for a subscription we have no plan for | Find the subscription in Stripe; if it is ours, create the plan row by hand or contact the developer. Do not refund yet |
| `renewal.amount_mismatch` | Stripe charged a different amount than the locked price (tax shown separately) | Compare invoice and plan in Stripe; the order was still created. Refund the difference in Stripe if wrong |
| `checkout.no_tax_fallback` | Order charged without tax (Stripe account has no head office address) | Account setting, see Stripe tax settings. Applies to renewals too |

## Situations

### Customer says they were charged after cancelling
1. `/admin/plans`: find the plan by email. Status `cancelled` and a `cancelledAt` date?
2. In Stripe (test or live), open the subscription id shown on the row: check `canceled_at` against the charge date.
3. Cancelled **before** the charge: refund in the Stripe Dashboard (full), reply to the customer. A cancellation made before a
   renewal is charged stops that renewal; this is a promise in the Terms.
4. Cancelled **after**: the charge was valid. The money-back guarantee covers a first order only and does not extend to
   renewals (refund policy). Decide as a goodwill matter; refund in Stripe if you choose to.
5. A refund appears on the order automatically (`charge.refunded`); nothing else to do.

### A renewal payment failed
Stripe retries for about three weeks (set in the Stripe Dashboard). The customer is emailed once, on the first failure.
The plan shows **past due**. A successful retry creates the renewal order and clears the state. After the last retry
Stripe cancels the subscription and the plan becomes **cancelled** with no order. Nothing to do unless the customer writes in:
point them to **Manage plan** on `/account` to update the card; Stripe then retries.

### Customer wants a refund on a renewal
The 90-day guarantee is for a first order only. Renewal refunds are a goodwill decision. Refund in the Stripe Dashboard
against the renewal charge (the renewal order carries the PaymentIntent id, so the refund records itself).

### Customer wants to pause or skip
The portal does not offer pause or skip in this release. Ask the customer to write to orders@chiarel.com. To skip one renewal:
in the Stripe Dashboard open the subscription and use **Update subscription > Pause payment collection**, then resume after
the date. Record what you did in the order's internal note. (A self-service version is a later iteration.)

### Plan stuck held after the order shipped
1. `/admin/plans`: press **Release**. This is safe to repeat.
2. If it keeps failing, open the subscription in Stripe. If `pause_collection` is set, clear it and set **Trial end** to the
   ship date plus 90 days, then in the database set the plan `status` to `active` and `nextRenewalAt` to that date (developer).
3. Never release a plan whose first order has not shipped.

### Replay a webhook
Stripe Dashboard > Developers > Webhooks > the endpoint > the event > **Resend**. Every handler is replay-safe: one order per
invoice, state changes are conditional, emails send once. Replaying is the standard fix after an outage.

### After a deploy
Check `/api/health` `uptimeSeconds`. Hostinger can keep the old process serving; webhook handlers on an old build will not know
the new events.

## What the customer is told, and where
Checkout page notice and Stripe's pay-button message; confirmation email (terms, how to cancel); reminder email 7 days before each
renewal (Stripe setting **Upcoming renewal events**); failed-payment email; cancelled email; Terms and FAQ; `/account` plan card.

## Not covered (known gaps)
Pause and skip are manual. Reminder lead time is a Stripe dashboard setting, not code. Renewals carry no tax until the Stripe
account has a head office address and registrations. Live-mode behaviour has not been run.
