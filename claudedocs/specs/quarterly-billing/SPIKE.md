# T0 spike results: Stripe behaviours the plan rests on

Run 2026-12-30 with `scripts/billing-spike.mjs` on a Stripe **test clock**, Stripe **test mode** (the script refuses
any key not starting `sk_test_`). Run twice, same results. Test clock and customers are cleaned up by the script.

| # | Assumption | Result | Evidence tier |
|---|------------|--------|---------------|
| A1 | Checkout `mode: "subscription"` accepts recurring + one-time `price_data`, `tax_behavior`, `custom_text.submit`, `subscription_data.metadata` | **Holds** without automatic tax: session created, has a URL, mode `subscription`. With `automatic_tax` Stripe rejects only for the known "head office address" account setting, the same condition the existing no-tax fallback handles | verified (session creation); completing a session needs a card, so it is checked at G3 |
| A2 | Hold at signup, then at dispatch clear `pause_collection` and set `trial_end = dispatch + 90 days` puts the next charge exactly there | **Holds.** Subscription becomes `trialing`, `pause_collection` null, next period end = `trial_end`. No invoice between release and renewal. The renewal invoice (`billing_reason = subscription_cycle`) is created and paid at `trial_end` to the second ($453.00 in the test) | verified |
| A2b | The release itself charges nothing | **Holds.** Release creates one `subscription_update` invoice, total $0, paid $0. Handlers must ignore any invoice that is not `subscription_cycle` | verified |
| A3 | PaymentIntent reachable from the invoices | **Holds** for both the first invoice and the renewal: `invoice.payments.data[0].payment.payment_intent` (retrieve the invoice with `expand: ["payments"]`) | verified |
| A4 | Upcoming-renewal reminder | `invoices.createPreview` returns the next invoice (amount due, period end) so the amount and date are known. Whether Stripe emits `invoice.upcoming` 7 days before depends on the dashboard setting (G1); the event itself was **not** fired in this spike | preview verified; event not verified |
| A5 | Portal configuration | **Not tested** in the spike; done in T8 and exercised at G3 | unknown |
| A6 | Automatic tax on renewals | **Not testable** until the Stripe account has a head office address (account setting, the same blocker the checkout fallback already logs). Renewal taxes were `[]`, consistent with no tax configured | unknown |
| extra | Cancel stops billing | **Holds.** After `subscriptions.cancel` and advancing 100 days, no new invoice | verified |

## Consequences for the plan

- The primary design stands. The Subscription Schedule fallback is not needed.
- Webhook rule confirmed necessary: only `invoice.paid` with `billing_reason = subscription_cycle` creates a renewal
  order. `subscription_create` (settled by checkout) and `subscription_update` ($0 at release) are ignored.
- Because `automatic_tax` is rejected on this account today, the subscription-mode session needs the same two-attempt
  fallback the one-time path has (already in the plan). Renewals will carry no tax until the account's tax setup is
  done; that is an account step, not code, and is stated in the plan's honest limits.
- Sessions in subscription mode cannot be completed without a card, so the end-to-end Checkout run is gate G3.
