---
title: "A 90-day delivery is three units at the repeat-customer unit price (3 x priceSub), not 2x"
author: Shams
date: 2026-12-30
branch: fix/quarterly-unit-pricing
id: l-69a54e63
scope: repo
status: active
replaces: l-a923791e
src: agent
touches:
  - lib/pricing.ts
---

## Decided
- Owner asked to follow the documented pricing: a repeat customer pays the per-unit subscription price (`priceSub`, about 20% below one-time per the Website Build Record Trust Stack; N1 is the approved $118 vs $138), and a bottle lasts 30 days.
- So one 90-day delivery (quarterly reorder or the 90-day plan) is `3 x priceSub` via `reorderPrice()` and `UNITS_PER_DELIVERY` in lib/pricing.ts; savings are `3 x (priceOneTime - priceSub)`. Essence $453 saves $114. `priceSub` values are unchanged, so no production price row needs updating.

## Tried and ruled out
- The interim 2 x priceSub price ($302) from the 45-day era: it made a 3-bottle delivery about 47% off, far past the documented 20%.

## Watch out
- Savings are shown in dollars only: never add "half price" or % off copy.
- The code still charges once (`mode: "payment"`); nothing renews yet.
