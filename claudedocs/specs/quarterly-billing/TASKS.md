# Quarterly reorder: real recurring billing (TASKS)

Phase 3 of spec-driven-development. Ordered, each task independently reviewable. "Gate" marks a step that needs the
owner before it runs. R-numbers trace to SPEC.md; nothing is added that the SPEC does not require.

| # | Task | Files | Covers | Gate |
|---|------|-------|--------|------|
| T0 | Spike on a Stripe test clock: prove the six assumptions in PLAN.md. Record results in `claudedocs/specs/quarterly-billing/SPIKE.md`. Test key only. | `scripts/billing-spike.ts` (kept, with `sk_live` guard) | R3, R10 | none |
| T1 | Prisma: `ReorderPlan` model; `Order.planId`, `renewalInvoiceId @unique`, `isRenewal`. Generate migration SQL; review it is additive only. | `prisma/schema.prisma`, `prisma/migrations/*` | R4 | none (local DB only) |
| T2 | `lib/billing/plan.ts`: `createPlanFromSession`, `holdPlan`, `releasePlansForOrder`, `syncPlanFromSubscription`; all Stripe writes carry idempotency keys; `[alert]` logs on failure. | `lib/billing/plan.ts` | R2, R5 | none |
| T3 | Checkout: subscription-mode session for bags with a reorder line (recurring plus one-time lines, `subscription_data.metadata`, `custom_text.submit`), unchanged otherwise; shared `sessionBase` for the tax fallback. | `app/api/checkout/route.ts` | R1, R2, R3, R8, R11 | none |
| T4 | Settle: PaymentIntent from the invoice in subscription mode; create plan once and hold collection on the paid transition. | `lib/order-payment.ts` | R4 | none |
| T5 | Renewal: `createRenewalOrder` (idempotent on `renewalInvoiceId`), amount cross-check, renewal email composer; plan `nextRenewalAt`. | `lib/billing/renewal.ts`, `lib/order-email.ts` | R4, R8 | none |
| T6 | Webhook: `invoice.paid` (cycle), `invoice.payment_failed`, `invoice.upcoming`, `customer.subscription.updated/deleted`; reminder, failed-payment and cancelled emails. | `app/api/webhooks/stripe/route.ts`, `lib/billing/emails.ts` | R4, R5, R6, R7 | none |
| T7 | Release at dispatch: call `releasePlansForOrder` after the shipped transition in the admin order route; failure leaves plan held and logged. | admin order update route, `lib/billing/plan.ts` | R3 (D1) | none |
| T8 | Portal: `POST /api/account/billing-portal` (session required, customer derived server-side, rate limited); `scripts/stripe-portal-config.ts` (test key only). | `app/api/account/billing-portal/route.ts`, `scripts/stripe-portal-config.ts` | R5, R11 | none |
| T9 | `/account` plan card (status, next renewal or "starts after your first delivery ships", amount, Manage plan button), replacing the static care copy for plan holders. | `app/account/page.tsx`, `components/account/ManagePlanButton.tsx` | R5 | none |
| T10 | Admin: Renewal badge in orders; `/admin/plans` list with held and needs-hold flags and release retry; RBAC per existing pattern. | `app/admin/plans/*`, `lib/admin-orders.ts` | support | none |
| T11 | Copy and version: Terms ("Quarterly reorder" section), checkout notice, FAQ, order email, refund policy wording that renewals are managed in the account; bump `REFUND_POLICY_VERSION`. Footer is not touched. | `app/terms/page.tsx`, `app/checkout/page.tsx`, `app/page.tsx`, `components/RefundPolicyContent.tsx`, `lib/order-email.ts` | R9 | none |
| T12 | Tests: the full list in PLAN section 9 (mocked Stripe) plus the unit tests for each new module; typecheck and the whole suite green. | `tests/*` | R12 | none |
| T13 | `scripts/billing-scenario.ts` test-clock scenario run against Stripe **test mode**; write `CONVERGE.md` with results and honest gaps. Runbook `claudedocs/runbooks/quarterly-billing.md`. | `scripts/`, `claudedocs/` | R12, support | none |
| T14 | Standing gates: predeploy-security-audit (webhook, portal IDOR, idempotency, logs, no card data), deploy-readiness-checklist, verification-before-completion; trail check; open PR. | n/a | R10, R11 | none |
| G1 | Owner adds the five webhook events, 7-day reminder setting and retry policy in the Stripe dashboard (test mode). I supply the exact click path. | Stripe dashboard | R6, R7 | **owner** |
| G2 | Production drift diff, then `prisma migrate deploy` (additive), before merging. | production DB | R4 | **owner explicit go** |
| G3 | Merge on green CI, deploy, check `/api/health` uptime, then a live test-mode purchase by the owner on the Stripe-hosted page and the test-clock run. | live | R12 | **owner** (card entry), merge on the standing "merge when green" |

Order: T0 first (may change the plan), then T1 to T12 in sequence (T2 before T3 to T7; T5 before T6), then T13, T14,
then G1 to G3. Nothing in T0 to T14 touches production. Live-mode keys, live charges and any env var change are
outside this task list.

## Traceability check

R1 T3 · R2 T2/T3 · R3 T0/T3/T7 · R4 T1/T4/T5/T6 · R5 T2/T6/T8/T9 · R6 T6/G1 · R7 T6/G1 · R8 T3/T5 · R9 T11 ·
R10 T0/T14/G3 · R11 T3/T8/T14 · R12 T12/T13/G3. Every requirement has a task; no task exists without one.
