import { describe, it, expect } from "vitest";
import { computeUnitPrice, computeLineSavings } from "./pricing";

// Pricing math is the highest-cost place for a silent bug on this site — a
// wrong number here means every order at that tier is mispriced, and
// nothing else would catch it before a customer does. These test the exact
// rule the platform audit flagged as duplicated between client and server
// (lib/cart-context.tsx vs. lib/cart-server.ts) before it was consolidated
// into lib/pricing.ts.

describe("computeUnitPrice", () => {
  it("prices the 90-day plan at 2x the stored subscription price", () => {
    expect(computeUnitPrice(151, 189, "ninetyDay")).toBe(302);
  });

  it("prices a quarterly reorder delivery the same as the 90-day plan", () => {
    expect(computeUnitPrice(151, 189, "subscription")).toBe(302);
  });

  it("prices a one-time purchase at the one-time rate, ignoring subscription pricing", () => {
    expect(computeUnitPrice(151, 189, "oneTime")).toBe(189);
  });

  it("holds the 2x relationship across different price points", () => {
    for (const sub of [46, 70, 78, 118, 126, 151, 372]) {
      expect(computeUnitPrice(sub, sub * 1.25, "ninetyDay")).toBe(sub * 2);
    }
  });

  it("charges the flat 2x for every product, with no founders discount", () => {
    expect(computeUnitPrice(118, 138, "ninetyDay", "n1-neck-decollete")).toBe(236);
    expect(computeUnitPrice(151, 189, "ninetyDay", "chiarel-essence")).toBe(302);
  });

  it("ignores the slug entirely for every mode", () => {
    expect(computeUnitPrice(118, 138, "subscription", "n1-neck-decollete")).toBe(236);
    expect(computeUnitPrice(118, 138, "oneTime", "n1-neck-decollete")).toBe(138);
  });
});

describe("computeLineSavings", () => {
  it("is zero for a one-time purchase (no discount to save)", () => {
    const unit = computeUnitPrice(151, 189, "oneTime");
    expect(computeLineSavings(189, unit, "oneTime", 1)).toBe(0);
  });

  it("compares a quarterly reorder delivery against 3x one-time (a 30-day bottle)", () => {
    const unit = computeUnitPrice(151, 189, "subscription"); // 302
    expect(computeLineSavings(189, unit, "subscription", 1)).toBe(265); // 567 - 302
  });

  it("compares the ninetyDay price against 3x one-time, not 1x", () => {
    const unit = computeUnitPrice(151, 189, "ninetyDay"); // 302
    // Naively comparing against a single one-time price (189) would produce
    // a negative "savings" of -113 — the bug this test exists to catch.
    expect(computeLineSavings(189, unit, "ninetyDay", 1)).toBe(567 - 302); // 265
  });

  it("scales linearly with quantity", () => {
    const unit = computeUnitPrice(151, 189, "subscription");
    expect(computeLineSavings(189, unit, "subscription", 3)).toBe(265 * 3);
  });
});
