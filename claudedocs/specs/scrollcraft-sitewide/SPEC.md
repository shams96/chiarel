# Spec: scrollcraft across chiarel.com + three launch-readiness copy fixes

Status: SPECIFY (awaiting owner review). Base: origin/main a258606. Branch: feat/scrollcraft-sitewide (PR to main, CI `check` must be green).

## Problem
1. Owner wants the scrollcraft gate applied to every page of chiarel.com.
2. An outside review flagged three launch-readiness items (tagline consistency, subscription self-service note, pre-order clarity).

## Surface classes (scrollcraft Step 1)
| Class | Routes | Treatment |
|---|---|---|
| STORY | `/`, `/house`, `/science` + 4 subpages, `/journal` + 4 articles, `/ritual`, `/shop`, `/shop/[slug]`, `/founding-100`, `/press` | Restraint subset + restrained scroll craft (reveals, one signature move per page max) |
| REGULATED | `/cart`, `/checkout`, `/order/[id]`, `/account`, `/account/login`, `/terms`, `/privacy`, `/sms-terms`, `/contact`, `/unsubscribed` | Restraint subset ONLY. No scroll motion, no reveals, nothing that hides content or animates a verified value |
| OPERATIONAL | `/assessment`, `/build-your-ritual`, `/admin/*` | Restraint subset; motion only for state change. Admin: audit and report, no restyle |

"Every page" is honoured as: the gate runs on every route. Cinematic craft is applied only to STORY. The skill forbids it on checkout, account and legal pages.

## Measured baseline on main (app + components, excluding admin)
- Uppercase `text-eyebrow` uses: 106 (rule: max one per three sections)
- Coloured left-edge accent stripes (`border-l-*`): 21
- Gradient text/hero gradients: 5 and 5
- `transition: all`: 1
- Em dash in JSX text or strings: 13 (143 including code comments; comments are not visible and are left alone)
- Scroll-driven CSS (`animation-timeline`): 0. `prefers-reduced-motion` handling: 10 references
- Static UI-tell test in repo: none (only `tests/checkout-form-a11y.test.ts`)

## Requirements
R1. Remove or justify each Step 2 tell on STORY/OPERATIONAL pages; on REGULATED pages remove them with no motion added.
R2. Scroll craft on STORY pages uses native CSS (`animation-timeline: view()`, `transform`/`opacity` only), fully off under `prefers-reduced-motion`, content visible with no JS and no motion.
R3. Add a repo test that fails if a Step 2 tell returns (em dash in visible strings, `transition-all`, `bg-clip-text`, gradient hero, `border-l-4` stripes, ungated animation).
R4. Measured evidence for Step 4 on every class: 375 px and desktop overflow, 44 px targets, contrast numbers (light and evening/dark theme), reduced motion, keyboard.
R5. The three copy items below.

## The three review items: verified against main
1. **Tagline.** Site is consistent: "The House of Clarity™" in layout, SEO, header, manifest, press, science, llms.txt, emails. "House of Skin Clarity™" appears nowhere in the repo. The mismatch is in the owner's outbound drafts, not the site. A third variant, "House of Skin Intelligence", was requested earlier for the bottle label. **Proposed: no site change; align the drafts to the site.**
2. **Subscription self-service.** `/terms` says pause/skip/cancel "is being built". Verified: `/account` has no such controls on main (only a "cancelled" status label). The Terms line is accurate. **Proposed: no change now.** Needs a decision before opening full traffic: build the controls, or keep the line and the email path.
3. **Pre-order clarity.** No public page says "pre-order", "founding list" or any ship date. The only availability language is N1's "Price to be announced / Not yet available for purchase" and generic "made to order, standard processing time before dispatch" in the cart. Founding Members (`/founding-100`) is a separate capture page. **Cannot be written without the real fact.** See Q2.

## Open questions (owner decides)
- Q1. Tagline: keep "The House of Clarity™" on the site and fix the drafts? (default yes)
- Q2. What is the true purchase state today for the four sellable SKUs: (a) orders ship now, (b) pre-order with a ship window, or (c) founding-list only? If (b), give the window (e.g. Q1 2027) and I will add one plain line to the PDP buy box, cart and checkout.
- Q3. Upstream scrollcraft `engine/` and `scripts/`: not installed. Nothing here needs them (`kie.mjs` spends money on generation, `serve.mjs --lan` exposes a folder to the network). The skill itself and its references are installed. Install the upstream pieces anyway? (default no)

## Out of scope
New imagery or video, new pages, subscription self-service build, copy changes beyond the three items, admin restyle, any change to checkout logic or Stripe flow, ingredient copy (see owner decisions of 2026-10-16).

## Success = done when
Tells at zero or each remaining one justified in writing; R3 test green in CI; Step 4 evidence recorded per class in `CONVERGE.md`; Q1 to Q3 answered and applied. Gaps named honestly at converge: no real phone, no assistive tech, no real-user comprehension test.
