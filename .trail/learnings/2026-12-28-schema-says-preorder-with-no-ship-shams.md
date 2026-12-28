---
title: Schema says PreOrder with no ship date; Lighthouse on live is blocked by the bot challenge
author: Shams
date: 2026-12-28
branch: feat/seo-schema-pass
id: l-9bb37199
scope: repo
status: active
src: agent
touches:
  - lib/seo.ts
  - tests/seo-pre-order.test.ts
---

## Decided
- Product/Offer JSON-LD uses schema.org/PreOrder (lib/seo.ts PRE_ORDER). No availabilityStarts: the owner said "ships Q2" but the site states no ship date; add one only when the owner wants it public.
- Journal Article schema omits datePublished/dateModified: the site records no article dates, so none are invented.
- Sitemap lastmod is the CONTENT_LAST_MODIFIED constant in lib/seo.ts; bump it when content changes.

## Tried and ruled out
- Lighthouse against https://chiarel.com returns 403 (Hostinger bot challenge). Measure a local production build or use field data instead.

## Watch out
- Worktree node_modules junctioned to the owner checkout lacks vitest; run npm ci in the worktree for real tsc/vitest results.
- tests/seo-pre-order.test.ts fails if InStock reappears in schema.
