import { describe, it, expect } from "vitest";
import { computeUnitPrice, computeLineSavings } from "./pricing";

// Pricing math is the highest-cost place for a silent bug on this site — a
// wrong number here means every order at that tier is mispriced, and
// nothing else would catch it before a customer does. These test the exact
// rule the platform audit flagged as duplicated between client and server
// (lib/cart-context.tsx vs. lib/cart-server.ts) before it was consolidated
// into lib/pricing.ts.

describe("computeUnitPrice", () => {
  it("prices the 90-day plan at three units of the repeat-customer unit price", () => {
    expect(computeUnitPrice(151, 189, "ninetyDay")).toBe(453);
  });

  it("prices a quarterly reorder delivery the same as the 90-day plan", () => {
    expect(computeUnitPrice(151, 189, "subscription")).toBe(453);
  });

  it("prices a one-time purchase at the one-time rate, ignoring subscription pricing", () => {
    expect(computeUnitPrice(151, 189, "oneTime")).toBe(189);
  });

  it("holds the three-unit relationship across different price points", () => {
    for (const sub of [46, 70, 78, 118, 126, 151, 372]) {
      expect(computeUnitPrice(sub, sub * 1.25, "ninetyDay")).toBe(sub * 3);
    }
  });

  it("charges the flat three units for every product, with no founders discount", () => {
    expect(computeUnitPrice(118, 138, "ninetyDay", "n1-neck-decollete")).toBe(354);
    expect(computeUnitPrice(151, 189, "ninetyDay", "chiarel-essence")).toBe(453);
  });

  it("ignores the slug entirely for every mode", () => {
    expect(computeUnitPrice(118, 138, "subscription", "n1-neck-decollete")).toBe(354);
    expect(computeUnitPrice(118, 138, "oneTime", "n1-neck-decollete")).toBe(138);
  });
});

describe("computeLineSavings", () => {
  it("is zero for a one-time purchase (no discount to save)", () => {
    const unit = computeUnitPrice(151, 189, "oneTime");
    expect(computeLineSavings(189, unit, "oneTime", 1)).toBe(0);
  });

  it("compares a quarterly reorder delivery against 3x one-time (a 30-day bottle)", () => {
    const unit = computeUnitPrice(151, 189, "subscription"); // 453
    expect(computeLineSavings(189, unit, "subscription", 1)).toBe(114); // 567 - 453
  });

  it("compares the ninetyDay price against 3x one-time, not 1x", () => {
    const unit = computeUnitPrice(151, 189, "ninetyDay"); // 453
    // Naively comparing against a single one-time price (189) would produce
    // a negative "savings" of -113 — the bug this test exists to catch.
    expect(computeLineSavings(189, unit, "ninetyDay", 1)).toBe(567 - 453); // 114
  });

  it("scales linearly with quantity", () => {
    const unit = computeUnitPrice(151, 189, "subscription");
    expect(computeLineSavings(189, unit, "subscription", 3)).toBe(114 * 3);
  });
});
