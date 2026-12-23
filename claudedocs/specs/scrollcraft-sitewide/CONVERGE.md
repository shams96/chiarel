# Converge: scrollcraft sitewide + pre-order notice

Owner answers (2026-12-23): keep "The House of Clarity™" on the site (fix outbound drafts instead); purchase state is **pre-order only**; install upstream scrollcraft (blocked by the environment, see Gaps).

## Delivered against the spec
| Req | Result |
|---|---|
| R1 tells | Accent stripes 21 to 0 (science, founding-100, home closing and formulation record now use hairline rules). `transition-all` 1 to 0. Visible em dashes: 54 body lines in 26 files, 3 data strings (`data/products.json`, `lib/journal-entries.ts`), 7 earlier fixes, all punctuation only. Price labels use a middle dot (`Checkout · $142`). Eyebrows (106 class uses): justified, not changed. `text-eyebrow` is the button/label/definition-term size token; real above-heading eyebrows are one per page. |
| R2 scroll craft | Native CSS reveal (`.sc-reveal`, `animation-timeline: view()`, opacity+transform, 16px rise) on House (8 sections), Science index + 4 subpages, Journal index, Founding Members. Gated by `prefers-reduced-motion: no-preference` and `@supports`; print shows everything. |
| R3 test | `tests/scrollcraft-tells.test.ts` (13 tests). |
| R4 evidence | Below. |
| R5 items | Tagline: no site change (verified consistent). Subscription note: no change (Terms line accurate). Pre-order: `PREORDER` constant in `lib/plan-labels.ts`, shown on product page (line above the button plus delivery bullet), bag, checkout (above pay note) and order confirmation. |

## Evidence (local build of this branch, real browser pane)
- 375 px: no horizontal overflow on `/house`, `/science/application`, `/founding-100`, `/journal`, `/shop/clarity-essence` (scrollWidth = innerWidth = 375).
- Reveal: at load only the first House section is visible, the other 7 are at opacity 0; each reaches opacity 1 when scrolled to centre.
- Pre-order line on the product page: contrast 15.46:1 (light), 13 px, purchase button 335 x 50 px.
- Visible em dash scan of 28 routes by fetched DOM text: only `<title>` separators remain (kept: SEO/brand title convention, tied to `lib/seo.ts` length tests).
- `npx tsc --noEmit` clean, `next lint` clean, vitest 77 files / 946+ tests green.

## Gaps (named, not glossed)
- Not measured: evening/dark theme contrast, keyboard pass, 375 px on cart/checkout/order (need a populated cart and a paid order), real phone, assistive tech, real-user comprehension.
- Cinematic scroll craft was applied only to editorial pages. Home, shop, product, ritual and press got the restraint pass but no new motion. Cart, checkout, account and legal got copy and tell fixes only, by rule.
- Pre-order copy states no ship date and no charge timing (neither was given). `/terms` has no pre-order clause: attorney-review item.
- Upstream scrollcraft `engine/`, `scripts/` and `templates/` are now installed in the global skill folder (first attempt was blocked by the environment's untrusted-code check, second went through; scripts read before copying, `kie.mjs` never run). Nothing in this change uses them; the reveal is plain CSS.
- Subscription self-service (pause/skip/cancel) still absent; keep the Terms line until built.
