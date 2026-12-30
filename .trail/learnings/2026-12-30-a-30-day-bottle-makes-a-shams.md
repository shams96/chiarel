---
title: "A 30-day bottle makes a 90-day delivery three units; savings are measured against three, price stays 2x stored"
author: Shams
date: 2026-12-30
branch: fix/savings-three-units
id: l-a923791e
scope: repo
status: active
replaces: l-66d5f271
src: agent
touches:
  - lib/pricing.test.ts
  - lib/pricing.ts
  - tests/cart-optimistic.test.ts
  - tests/cart.test.ts
  - tests/pdp-purchase-options.test.ts
---

## Decided
- Owner confirmed a bottle lasts 30 days, so one 90-day delivery holds three units. `UNITS_PER_DELIVERY = 3` in lib/pricing.ts is the savings baseline (Essence: 3 x $189 = $567 vs $302, saves $265).
- Price per delivery is unchanged: `reorderPrice()` = 2x stored `priceSub` (`REORDER_PRICE_FACTOR`). The owner asked only to update the savings; the two constants are now separate.
- Quarterly reorder replaces the 45-day subscription (every 90 days); stored `priceSub` stays half of the old per-delivery figure so no production price row changes. One-time shows no per-day figure.

## Watch out
- At $302 for three bottles each bottle costs about $101 against $189 one-time, roughly 47% off. Savings are shown in dollars, never as a percent; do not add "half price" or % off copy.
- The code still charges once (`mode: "payment"`); nothing renews yet.
