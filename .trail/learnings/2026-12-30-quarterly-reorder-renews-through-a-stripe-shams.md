---
title: Quarterly reorder renews through a Stripe subscription held until the first order ships; release sets trial_end to ship date + 90 days
author: Shams
date: 2026-12-30
branch: feat/quarterly-billing
id: l-55454476
scope: repo
status: active
src: agent
touches:
  - app/api/checkout/route.ts
  - lib/billing/plan.ts
  - claudedocs/specs/quarterly-billing/SPIKE.md
  - lib/billing/portal.ts
---

## Decided
- A bag with a reorder line creates the Checkout Session in subscription mode (app/api/checkout/route.ts): reorder lines recur every 90 days, every other line is one-time on the first invoice. No reorder line stays mode payment.
- The plan (ReorderPlan, lib/billing/plan.ts) is created held and collection is paused when the first payment settles. Marking the origin order shipped in /api/admin/orders/[id] calls releasePlansForOrder: clears pause_collection and sets trial_end = shippedAt + 90 days, so the first renewal is exactly 90 days after dispatch (proven on a Stripe test clock, claudedocs/specs/quarterly-billing/SPIKE.md). Release creates a $0 subscription_update invoice; only invoice.paid with billing_reason subscription_cycle makes a renewal Order, unique on Order.renewalInvoiceId.
- Customer self-service is the Stripe portal; its configuration is found or created by metadata in lib/billing/portal.ts, so there is no env var or setup script.
## Tried and ruled out
- Subscription Schedule fallback: not needed, the pause plus trial_end approach worked.
- A subscription_pause portal option: not in this Stripe SDK version, removed.
## Watch out
- A subscription-mode session has no payment_intent; refunds and disputes match on stripePaymentIntentId, so lib/billing/plan.ts paymentIntentForSession resolves it from the first invoice's payments.
- Automatic tax is rejected on this Stripe account until a head office address is set, so renewals carry no tax until then (same fallback as checkout).
- The migration 20261230000000_reorder_plan is additive but manual on production: drift diff and the owner's go first, then merge.
