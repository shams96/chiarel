---
paths:
  - "lib/billing/**"
  - "lib/order-payment.ts"
  - "lib/stripe.ts"
  - "lib/pricing.ts"
  - "app/api/checkout/**"
  - "app/api/webhooks/**"
  - "app/api/account/billing-portal/**"
---

# Payments and billing

- Amounts are computed on the server from product data. Never trust a price, quantity or discount from the request.
- Every Stripe write that creates or changes something carries an idempotency key.
- Webhook handlers are replay-safe: a unique column per external id (for example `Order.renewalInvoiceId`) and conditional updates.
  A handler that fails returns 500 so Stripe redelivers. Signature verification is never loosened.
- A customer or Stripe id comes from the signed-in session or the database, never from the request body.
- Reorder pricing: a 90-day delivery is three units. Use the helpers in `lib/pricing.ts` (`REORDER_DAYS`, `reorderPrice`); do not recompute by hand.
- Problems that need a person are logged with an `[alert] <area>.<event>` prefix so they can be searched for.
- No card data touches our server. Stripe Checkout and the Stripe-hosted portal only.
- Scripts that call Stripe refuse any key that does not start with `sk_test_`.
- If refund or renewal wording changes, bump `REFUND_POLICY_VERSION` in `components/RefundPolicyContent.tsx`.
