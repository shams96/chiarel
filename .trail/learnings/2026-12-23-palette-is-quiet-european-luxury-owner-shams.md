---
title: "Palette is Quiet European Luxury (owner-approved Dec 2026): token names unchanged, values remapped; logo PNGs and product-coded colours deliberately not"
author: Shams
date: 2026-12-23
branch: feat/quiet-european-luxury
id: l-6aa4e6e0
scope: repo
status: active
replaces: l-161bc285
src: agent
touches:
  - app/build-your-ritual/page.tsx
  - app/checkout/page.tsx
  - app/error.tsx
  - app/global-error.tsx
  - app/globals.css
  - app/manifest.ts
  - app/not-found.tsx
  - components/CartDrawer.tsx
  - components/CartPageContent.tsx
  - components/ComingSoonPackshot.tsx
---

## Decided
The owner approved the "Quiet European Luxury" palette and it replaces the Apple palette (PR 145). Only VALUES changed in app/globals.css; the token names stayed so components needed no edits: ink = Midnight Navy 4 11 21 (#040B15), cloud = Warm Ivory 247 243 238 (#F7F3EE, the dominant ground), ivory/white = 255 (clean product and info sections), ochre = Classic Burgundy 100 0 0 (#640000, buttons, links, accents), garden = Deep Rouge 66 0 1 (#420001, premium fills), champagne = Dusty Rose 182 126 125 (#B67E7D, decorative only), peach/peachdust = a Dusty Rose tint. Evening is the same set on a Midnight Navy page with Dusty Rose accents (5.9:1). Primary buttons are bg-ochre with hover:bg-garden. The ingredients section (HomeProof) is a navy feature through a nested data-theme="dark" (plus a `:not(:root)` colour rule in globals.css). Footer.tsx stays untouched: its navy ground, hover and outline-stroke recolour are CSS overrides in globals.css (`footer.bg-cloud ...`). The type stays Libre Bodoni and Jost; the brief's Cormorant/Manrope was optional and the existing fonts are self-hosted and ratified.

## Tried and ruled out
Remapping product-coded colours: lib/color.ts and the swatch dots describe real packaging (Formal Garden green glass, peach-dust Eye jar), so they keep their old values; the audit flags them as "old colours" on purpose. Recolouring the logo PNGs: the brief says keep the logo, so they are still rgb(29,29,31) and sit a hair off the navy type (the Nov 5 "one grade" rule no longer holds exactly). Dusty Rose as small text on white: 3.2:1, so it is decoration and navy-on-rose only.

## Watch out
A navy token on the navy footer is invisible: `.text-ink` inside footer.bg-cloud needed `[data-theme="light"] footer.bg-cloud .text-ink` to use the cloud token. The press kit still offers "Wordmark, Red Ochre" SVGs in the old rust. Tests that pinned the old values (day-evening-theme, soft-ink, text-colour-standard, focus-ladder) were updated, not loosened; a new one pins Day AA pairs.
