"use client";

import { useState } from "react";
import Image from "next/image";
import { getProduct, productImageAlt, isPurchasable, type Product } from "@/lib/products";
import { useCart, unitPrice } from "@/lib/cart-context";
import { reorderPrice } from "@/lib/pricing";
import PageHead from "@/components/layout/PageHead";
import Container from "@/components/layout/Container";

// Ritual order: morning first, then the evening steps, lightest texture first.
const RITUAL_SLUGS = [
  "chiarel-essence",
  "terra-radiance-creme",
  "eye-contour-concentrate",
  "recovery-masque",
  "n1-neck-decollete",
];

// Six-column grid at lg, each tile two columns wide: the fourth tile starts at
// column 2 so a final row of two sits centred under the row of three.
const tileStart = (i: number) => (i === 3 ? "lg:col-start-2" : "");

export default function BuildYourRitualPage() {
  const { add } = useCart();
  // All five products are first-class ritual steps (Eye is a full step;
  // not an add-on). Only priced products are selectable; an unpriced one renders
  // as a non-selectable "coming soon" tile, excluded from the toggle set, the
  // subtotal and the add-to-bag loop.
  const ritualProducts = RITUAL_SLUGS.map((slug) => getProduct(slug)).filter(
    (p): p is Product => Boolean(p)
  );
  const selectableProducts = ritualProducts.filter(isPurchasable);
  const comingSoonProducts = ritualProducts.filter((p) => !isPurchasable(p));

  const [selected, setSelected] = useState<Set<string>>(
    new Set(selectableProducts.map((p) => p.slug))
  );
  const [adding, setAdding] = useState(false);

  const toggle = (slug: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const chosen = selectableProducts.filter((p) => selected.has(p.slug));
  const subtotal = chosen.reduce(
    (sum, p) => sum + unitPrice(p, "subscription"),
    0
  );

  const handleAdd = async () => {
    if (chosen.length === 0 || adding) return;
    setAdding(true);
    for (const p of chosen) {
      await add(p.slug, "subscription");
    }
    setAdding(false);
  };

  return (
    <>
      <PageHead lines={["Build Your", "Ritual"]}>
        <p>
          Choose exactly the steps your skin needs from the five-product CHIAREL
          ritual. Each is priced and delivered on its own, nothing is bundled
          into a set price, so what you leave out costs you nothing.
        </p>
      </PageHead>
      <Container className="pb-section pt-6">

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {selectableProducts.map((p, i) => {
          const isSelected = selected.has(p.slug);
          return (
            <button
              key={p.slug}
              onClick={() => toggle(p.slug)}
              aria-pressed={isSelected}
              className={`btn-press flex flex-col items-start gap-3 rounded-sm border p-4 text-left transition lg:col-span-2 ${tileStart(i)} ${
                isSelected
                  ? "border-ochre bg-ochre/5"
                  : "border-ink/15 hover:border-ink/30"
              }`}
            >
              <div
                className="relative aspect-square w-full overflow-hidden bg-cloud [[data-theme=dark]_&]:bg-ivory"
              >
                <Image
                  src={p.image}
                  alt={productImageAlt(p)}
                  fill
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="object-contain p-4"
                />
                <div
                  className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border text-[12px] ${
                    isSelected
                      ? "border-ochre bg-ochre text-ivory"
                      : "border-ink/30 bg-ivory/80 text-transparent"
                  }`}
                  aria-hidden="true"
                >
                  ✓
                </div>
              </div>
              <div>
                <p className="text-eyebrow uppercase text-ink">
                  {[p.timeOfUse, p.descriptor].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-1 text-sm font-medium leading-tight">
                  {p.name}
                </p>
                <p className="mt-1 text-sm text-ink">
                  ${reorderPrice(p.price.subscription)} with quarterly reorder
                </p>
              </div>
            </button>
          );
        })}

        {comingSoonProducts.map((p, j) => (
          <div
            key={p.slug}
            aria-disabled="true"
            className={`flex flex-col items-start gap-3 rounded-sm border border-ink/10 bg-cloud/20 p-4 text-left opacity-70 lg:col-span-2 ${tileStart(selectableProducts.length + j)}`}
          >
            <div
              className="relative aspect-square w-full overflow-hidden bg-cloud [[data-theme=dark]_&]:bg-ivory"
            >
              <Image
                src={p.image}
                alt={productImageAlt(p)}
                fill
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                className="object-contain p-4"
              />
              <span className="absolute left-2 top-2 bg-ivory/90 px-2 py-1 text-eyebrow uppercase text-ink">
                Coming Soon
              </span>
            </div>
            <div>
              <p className="text-eyebrow uppercase text-ink">
                {[p.timeOfUse, p.descriptor].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1 text-sm font-medium leading-tight">
                {p.name}
              </p>
              <p className="mt-1 text-sm text-ink">Price to be announced</p>
            </div>
          </div>
        ))}
      </div>

      <div className="sticky bottom-6 mt-12 flex flex-col items-center gap-3 rounded-sm border border-ink/15 bg-ivory/95 p-6 shadow-lg backdrop-blur sm:flex-row sm:justify-between">
        <p className="text-sm">
          <span className="font-medium">
            {chosen.length} {chosen.length === 1 ? "step" : "steps"} selected
          </span>
          <span className="ml-2 text-ink">
            · ${subtotal} every 90 days
          </span>
        </p>
        <button
          onClick={handleAdd}
          disabled={chosen.length === 0 || adding}
          className="btn-press min-h-[44px] w-full bg-ink px-8 text-center text-eyebrow uppercase text-ivory transition hover:bg-ochre disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
        >
          {adding ? "Adding…" : "Add to Bag"}
        </button>
      </div>
      </Container>
    </>
  );
}
