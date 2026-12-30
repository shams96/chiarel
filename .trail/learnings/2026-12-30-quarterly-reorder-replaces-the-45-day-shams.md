---
title: Quarterly reorder replaces the 45-day subscription; stored priceSub is half of one 90-day delivery
author: Shams
date: 2026-12-30
branch: feat/returns-flow
id: l-66d5f271
scope: repo
status: active
src: agent
touches:
  - app/account/page.tsx
  - app/assessment/page.tsx
  - app/build-your-ritual/page.tsx
  - app/checkout/page.tsx
  - app/contact/page.tsx
  - app/page.tsx
  - "app/shop/[slug]/page.tsx"
  - app/terms/page.tsx
  - components/CartDrawer.tsx
  - components/ProductCard.tsx
---

## Decided
- Owner moved the recurring plan to a quarterly reorder (every 90 days, IM8 style) and asked to remove all 45-day wording and math.
- Stored `priceSub` / `price.subscription` (catalog and prod DB) is unchanged: it is half the price of one 90-day delivery. Every displayed or charged 90-day price goes through `reorderPrice()` in lib/pricing.ts (factor 2), so no production price row changes.
- The 90-day plan (paid once, `ninetyDay`) stays because the Founding 100 terms use it; it now costs the same as one quarterly reorder delivery.
- One-time purchase shows no per-day figure: a per-day number needs a bottle-lifetime claim the owner has not confirmed.

## Tried and ruled out
- Doubling prices in data/products.json: the prod DB priceSub rows are authoritative for the cart and would mismatch until hand-updated.

## Watch out
- Savings baseline assumes one 90-day delivery equals two one-time units (REORDER_PRICE_FACTOR). If a bottle lasts 30 days, a quarter is three, and price, savings and the factor need revisiting.
- The code still charges once (`mode: "payment"`); nothing actually renews yet.
