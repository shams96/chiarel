import { describe, it, expect } from "vitest";
import { productJsonLd, productListJsonLd, offerCatalogJsonLd, articleJsonLd, CONTENT_LAST_MODIFIED } from "@/lib/seo";
import sitemap from "@/app/sitemap";

const p = {
  slug: "x", name: "X", sku: "1", descriptor: "d", blurb: "b", image: "/i.jpg",
  price: { oneTime: 100 }, color: { name: "c" },
};

describe("structured data matches the pre-order-only storefront", () => {
  it("never claims InStock", () => {
    const all = JSON.stringify([productJsonLd(p), productListJsonLd([p]), offerCatalogJsonLd([p])]);
    expect(all).not.toContain("InStock");
    expect(all).toContain("schema.org/PreOrder");
  });
  it("sitemap lastmod is a stable content date, not the build time", () => {
    for (const u of sitemap()) expect(u.lastModified).toBe(CONTENT_LAST_MODIFIED);
  });
  it("article schema carries the absolute page URL and image", () => {
    const a = articleJsonLd({ headline: "h", description: "d", path: "/journal/a", image: "/i.jpg" });
    expect(a.mainEntityOfPage).toBe("https://chiarel.com/journal/a");
    expect(a.image).toBe("https://chiarel.com/i.jpg");
  });
});
