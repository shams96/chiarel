import { describe, expect, it } from "vitest";
import { purchaseOptionSummary, computeUnitPrice, perDayPrice } from "@/lib/pricing";
import { products, isPurchasable } from "@/lib/products";

describe("purchaseOptionSummary (PDP purchase box)", () => {
  it("Essence: Ritual Plan is three repeat-customer units, saving measured against three one-time bottles", () => {
    const s = purchaseOptionSummary("chiarel-essence", 151, 189);
    expect(s.ritual).toEqual({ total: 453, saving: 114 }); // 567 - 453
    expect(s.subscription).toEqual({ perDelivery: 453, saving: 114 });
    expect(s.oneTime).toEqual({ price: 189 });
  });

  it("N1 gets the same flat Ritual Plan as every product, with no founders discount", () => {
    const s = purchaseOptionSummary("n1-neck-decollete", 118, 138);
    expect(s.ritual.total).toBe(354); // 3 x 118
    expect(s.ritual.saving).toBe(60); // 414 - 354
    expect(s.subscription.saving).toBe(60);
  });

  it("never reports a negative saving", () => {
    const s = purchaseOptionSummary("some-slug", 200, 100);
    expect(s.ritual.saving).toBe(0);
    expect(s.subscription.saving).toBe(0);
  });

  it("matches the cart's computeUnitPrice for every purchasable product", () => {
    for (const p of products.filter(isPurchasable)) {
      const s = purchaseOptionSummary(p.slug, p.price.subscription, p.price.oneTime);
      expect(s.ritual.total).toBe(computeUnitPrice(p.price.subscription, p.price.oneTime, "ninetyDay", p.slug));
      expect(s.subscription.perDelivery).toBe(computeUnitPrice(p.price.subscription, p.price.oneTime, "subscription", p.slug));
      expect(s.oneTime.price).toBe(computeUnitPrice(p.price.subscription, p.price.oneTime, "oneTime", p.slug));
    }
  });
});

describe("perDayPrice", () => {
  it("Essence: $453 per 90-day delivery is $5.03 a day", () => {
    expect(perDayPrice(453)).toBe("5.03");
  });

  it("defaults to a 90-day supply", () => {
    expect(perDayPrice(453, 90)).toBe(perDayPrice(453));
  });
});
