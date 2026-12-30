"use client";

import { radioTargetIndex } from "@/lib/radio-nav";
import { type KeyboardEvent } from "react";
import Link from "next/link";
import { useCart } from "@/lib/cart-context";
import { purchaseOptionSummary, perDayPrice } from "@/lib/pricing";
import { track } from "@/lib/analytics";
import { setSelectedTier, useSelectedTier } from "@/lib/pdp-plan";
import { addCtaLabel, tierToMode, type Tier, PREORDER } from "@/lib/plan-labels";

/** Id the sticky bar watches: it appears only once this button has scrolled out of view. */
export const PURCHASE_CTA_ID = "purchase-cta";

// How the three options work, as implemented by the cart and checkout
// (lib/pricing.ts, app/api/checkout/route.ts) and stated in /terms:
//  - The 90-Day Plan: ONE payment for a 90-day supply, ONE delivery.
//  - Quarterly reorder: the same price per 90-day delivery, renewing every 90
//    days until paused or cancelled.
//  - One-time: full price, one delivery.
// Savings shown are always against the one-time price for the same amount of
// product, computed by purchaseOptionSummary() from the same pricing code the
// cart uses.
export default function PurchaseOptions({
  slug,
  subscription,
  oneTime,
}: {
  slug: string;
  subscription: number;
  oneTime: number;
}) {
  // Shared with the sticky purchase bar (lib/pdp-plan.ts), so both add the plan shown here.
  const tier = useSelectedTier(slug);
  const chooseTier = (next: Tier) => {
    if (next !== tier) track("subscribe_toggle", { item_id: slug, plan: next });
    setSelectedTier(slug, next);
  };
  const { add } = useCart();

  // Radio pattern: one tab stop (the selected option); arrows move and select.
  const TIERS: Tier[] = ["single", "ninetyDay", "oneTime"];
  const onGroupKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = radioTargetIndex(TIERS.length, TIERS.indexOf(tier), e.key);
    if (target === null) return;
    e.preventDefault();
    chooseTier(TIERS[target]);
    e.currentTarget.querySelector<HTMLElement>(`[data-tier="${TIERS[target]}"]`)?.focus();
  };

  const summary = purchaseOptionSummary(slug, subscription, oneTime);

  // The single primary price: whatever is selected, labelled in plain words.
  const primary =
    tier === "ninetyDay"
      ? {
          price: summary.ritual.total,
          perDay: perDayPrice(summary.ritual.total),
          label: "",
          saving: 0,
          savingNote: "",
        }
      : tier === "single"
        ? {
            price: summary.subscription.perDelivery,
            perDay: perDayPrice(summary.subscription.perDelivery),
            label: "per delivery · every 90 days",
            saving: summary.subscription.saving,
            savingNote: "per delivery vs. one-time",
          }
        : {
            price: summary.oneTime.price,
            perDay: "",
            label: "one-time · single delivery",
            saving: 0,
            savingNote: "",
          };

  const optionClass = (selected: boolean) =>
    `btn-press flex w-full items-start justify-between gap-4 rounded-sm border px-4 py-2.5 text-left transition ${
      selected ? "border-ochre bg-white" : "border-ink/15 bg-transparent hover:border-ink/30"
    }`;

  return (
    <div>
      {/* One primary price for the selected option. aria-live so a screen
          reader hears the price change when the plan changes. */}
      <div aria-live="polite">
        <p className="flex flex-wrap items-baseline gap-x-2">
          {primary.perDay ? (
            <>
              <span className="font-serif text-4xl leading-none">${primary.perDay}</span>
              <span className="text-[13px] text-ink">a day</span>
            </>
          ) : (
            <span className="font-serif text-4xl leading-none">${primary.price}</span>
          )}
        </p>
        {tier !== "ninetyDay" && (
          <>
            <p className="mt-1.5 text-[13px] text-ink">
              ${primary.price} · {primary.label}
            </p>
            <p className="mt-1.5 min-h-[1.25rem] text-[13px] text-ochre">
              {primary.saving > 0
                ? `You save $${primary.saving} ${primary.savingNote}`
                : summary.subscription.saving > 0
                  ? `Reorder quarterly and save $${summary.subscription.saving} per delivery`
                  : ""}
            </p>
          </>
        )}
      </div>

      {/* role="radiogroup"/"radio": a mutually exclusive choice; aria-checked
          carries the same state sighted users get from the ochre border. */}
      <div role="radiogroup" aria-label="Purchase plan" onKeyDown={onGroupKeyDown} className="mt-4 space-y-2">
        <button
          type="button"
          role="radio"
          aria-checked={tier === "single"}
          data-tier="single"
          tabIndex={tier === "single" ? 0 : -1}
          onClick={() => chooseTier("single")}
          className={optionClass(tier === "single")}
        >
          <span className="min-w-0">
            <span className="block text-[12px] uppercase tracking-[0.16em] text-ink">
              Reorder quarterly &amp; save
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-ink">
              Renews every 90 days
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-serif text-xl leading-tight">
              ${summary.subscription.perDelivery}
              <span className="ml-1 font-sans text-[12px] text-ink">/ delivery</span>
            </span>
            {summary.subscription.saving > 0 && (
              <span className="block text-[12px] text-ochre">
                Save ${summary.subscription.saving} each
              </span>
            )}
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={tier === "ninetyDay"}
          data-tier="ninetyDay"
          tabIndex={tier === "ninetyDay" ? 0 : -1}
          onClick={() => chooseTier("ninetyDay")}
          className={optionClass(tier === "ninetyDay")}
        >
          <span className="min-w-0">
            <span className="block text-[12px] uppercase tracking-[0.16em] text-ochre">
              The 90-Day Plan
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-ink">
              90 days, paid once: ${summary.ritual.total}
            </span>
          </span>
          <span className="shrink-0 text-right">
            {summary.ritual.saving > 0 && (
              <span className="block text-[12px] text-ochre">Save ${summary.ritual.saving}</span>
            )}
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={tier === "oneTime"}
          data-tier="oneTime"
          tabIndex={tier === "oneTime" ? 0 : -1}
          onClick={() => chooseTier("oneTime")}
          className={optionClass(tier === "oneTime")}
        >
          <span className="min-w-0">
            <span className="block text-[12px] uppercase tracking-[0.16em] text-ink">
              One-time purchase
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-ink">
              Single delivery
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-serif text-xl leading-tight">${summary.oneTime.price}</span>
          </span>
        </button>
      </div>

      <p className="mt-3 text-[13px] leading-snug text-ink">
        <strong className="font-medium">{PREORDER.badge}.</strong> Ships after launch.
      </p>

      <button
        id={PURCHASE_CTA_ID}
        type="button"
        onClick={() => add(slug, tierToMode(tier))}
        className="btn-press mt-3 w-full bg-ink py-4 text-[12px] uppercase tracking-[0.25em] text-ivory transition hover:bg-ochre"
      >
        {addCtaLabel(tier)}
      </button>

      {/* Delivery and returns at the point of purchase. Every statement here
          is taken from /terms (Quarterly reorder, Shipping, The 90-Day Guarantee). */}
      <ul className="mt-4 space-y-2 text-[12px] leading-relaxed text-ink">
        <li>
          <span className="text-ink">{PREORDER.badge}.</span> {PREORDER.detail}
        </li>
        <li>
          <Link href="/terms#guarantee" className="tap-area text-ink underline decoration-ink/30 hover:text-ochre">
            90-Day Guarantee
          </Link>{" "}
          on your first order: if you are not satisfied, we refund the product price in full. No
          need to return the product.
        </li>
        {tier === "single" && (
          <li>
            Quarterly reorders renew every 90 days at the price shown until paused or
            cancelled. To change or cancel before a renewal, contact us as described in the{" "}
            <Link href="/terms" className="tap-area underline decoration-ink/30 hover:text-ochre">
              terms
            </Link>
            .
          </li>
        )}
        <li>
          Complimentary shipping on every order.{" "}
          <Link href="/terms" className="tap-area underline decoration-ink/30 hover:text-ochre">
            Full shipping &amp; returns policy
          </Link>
        </li>
      </ul>
      <p className="mt-3 text-[12px] text-ink">
        Formulated under pharmacist guidance at Natural You Srl, Isola del Liri.
      </p>
    </div>
  );
}
