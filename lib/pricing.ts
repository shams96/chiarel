// Single source of truth for the cart pricing rule, shared by the client
// (lib/cart-context.tsx, pricing a product before it's in the cart) and the
// server (lib/cart-server.ts, pricing an actual cart line from the DB). The
// two used to hand-duplicate this exact rule with no shared import — a real
// business-logic risk, not just a data-shape one: the 90-day multiplier
// could change on one side and not the other with nothing to catch it.

import { PLAN_NAME } from "@/lib/plan-labels";

export type CartMode = "ninetyDay" | "subscription" | "oneTime";

/**
 * The stored subscription price (`priceSub`, `price.subscription`) is half the
 * price of one 90-day delivery. Catalog and database rows keep that figure, so
 * no production price row changes; every price a customer sees or is charged
 * for a 90-day delivery goes through reorderPrice().
 */
export const REORDER_PRICE_FACTOR = 2;

/** Days between quarterly reorder deliveries, and the supply one delivery covers. */
export const REORDER_DAYS = 90;

/**
 * One bottle lasts 30 days (owner, Dec 2026), so a 90-day delivery holds three.
 * Savings are measured against buying that many one-time units.
 */
export const UNITS_PER_DELIVERY = 3;

/** Price of one 90-day delivery, from the stored subscription price. */
export function reorderPrice(priceSubscription: number): number {
  return priceSubscription * REORDER_PRICE_FACTOR;
}

export function computeUnitPrice(
  priceSubscription: number,
  priceOneTime: number,
  mode: CartMode,
  slug?: string
): number {
  // The 90-day plan (paid once) and the quarterly reorder are the same price
  // per 90-day delivery; only the reorder renews.
  return mode === "oneTime" ? priceOneTime : reorderPrice(priceSubscription);
}

/** Per-line savings vs. paying one-time for the same quantity and mode. */
export function computeLineSavings(
  priceOneTime: number,
  unitPrice: number,
  mode: CartMode,
  qty: number
): number {
  const oneTimeEquivalent = mode === "oneTime" ? priceOneTime : priceOneTime * UNITS_PER_DELIVERY;
  return (oneTimeEquivalent - unitPrice) * qty;
}

export type PurchaseOptionSummary = {
  /** The 90-day plan: one payment for a 90-day supply, one delivery. */
  ritual: { total: number; saving: number };
  /** Quarterly reorder: price per delivery, renewing every 90 days. */
  subscription: { perDelivery: number; saving: number };
  /** One-time purchase at full price. */
  oneTime: { price: number };
};

/**
 * Everything the PDP purchase box displays, derived from the same
 * computeUnitPrice / computeLineSavings the cart and server use, so what the
 * page advertises cannot drift from what the cart charges. Savings are
 * measured against the one-time price for the same amount of product (a
 * 90-day delivery against the matching one-time units). A saving is never
 * negative.
 */
export function purchaseOptionSummary(
  slug: string,
  priceSubscription: number,
  priceOneTime: number
): PurchaseOptionSummary {
  const ritualTotal = computeUnitPrice(priceSubscription, priceOneTime, "ninetyDay", slug);
  return {
    ritual: {
      total: ritualTotal,
      saving: Math.max(0, computeLineSavings(priceOneTime, ritualTotal, "ninetyDay", 1)),
    },
    subscription: {
      perDelivery: reorderPrice(priceSubscription),
      saving: Math.max(
        0,
        computeLineSavings(priceOneTime, reorderPrice(priceSubscription), "subscription", 1)
      ),
    },
    oneTime: { price: priceOneTime },
  };
}

/**
 * Price per day of use, in dollars to the cent, for a price covering `days`
 * days (a 90-day delivery by default). Display-only: derived from the same
 * prices the cart charges, so the headline per-day figure cannot drift from
 * checkout.
 */
export function perDayPrice(price: number, days: number = REORDER_DAYS): string {
  return (Math.round((price / days) * 100) / 100).toFixed(2);
}

export type PlanOption = { mode: CartMode; label: string; detail: string; price: number };

/**
 * The three plans a bag line can be switched between, with the same prices
 * the cart charges. Order matches the product page: Ritual Plan first.
 */
export function planOptions(slug: string, priceSubscription: number, priceOneTime: number): PlanOption[] {
  return [
    {
      mode: "ninetyDay",
      label: PLAN_NAME.ninetyDay,
      detail: "90-day supply, one delivery",
      price: computeUnitPrice(priceSubscription, priceOneTime, "ninetyDay", slug),
    },
    {
      mode: "subscription",
      label: PLAN_NAME.subscription,
      detail: `renews every ${REORDER_DAYS} days`,
      price: computeUnitPrice(priceSubscription, priceOneTime, "subscription", slug),
    },
    {
      mode: "oneTime",
      label: PLAN_NAME.oneTime,
      detail: "single delivery",
      price: computeUnitPrice(priceSubscription, priceOneTime, "oneTime", slug),
    },
  ];
}
