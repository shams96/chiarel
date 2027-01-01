// Shaping of quarterly reorder plans for the admin console. Pure, so it is unit-testable.
export type PlanRow = {
  id: string;
  email: string;
  status: string;
  stripeSubscriptionId: string;
  nextRenewalAt: Date | null;
  releasedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  originOrder: { id: string; fulfilmentStatus: string; shippedAt: Date | null };
};

export const PLAN_STATUS_LABEL: Record<string, string> = {
  held: "Held until the first delivery ships",
  active: "Active",
  paused: "Paused by the customer",
  past_due: "Payment failed, retrying",
  cancelled: "Cancelled",
};

export function presentPlan(p: PlanRow) {
  return {
    id: p.id,
    email: p.email,
    status: p.status,
    statusLabel: PLAN_STATUS_LABEL[p.status] ?? p.status,
    stripeSubscriptionId: p.stripeSubscriptionId,
    createdAt: p.createdAt,
    nextRenewalAt: p.nextRenewalAt,
    releasedAt: p.releasedAt,
    cancelledAt: p.cancelledAt,
    originOrderId: p.originOrder.id,
    originFulfilment: p.originOrder.fulfilmentStatus,
    originShippedAt: p.originOrder.shippedAt,
    // The first delivery has shipped but the clock was never started (a Stripe failure at
    // the time of shipping): the one case that needs a person to press Release.
    needsRelease: p.status === "held" && p.originOrder.shippedAt !== null,
  };
}
