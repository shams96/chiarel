import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withRole } from "@/lib/auth";
import { withApiErrorHandling } from "@/lib/api-error";
import { auditEntry } from "@/lib/audit";
import { releasePlansForOrder } from "@/lib/billing/plan";

type RouteContext = { params: Promise<{ id: string }> };

// Retry starting a plan's 90-day clock when shipping the first order could not reach Stripe.
// Idempotent: a plan that is already released is left alone. Same roles that may ship.
export const POST = withApiErrorHandling(
  withRole<[RouteContext]>(["ADMIN", "MEMBER"], async (req, user, { params }) => {
    const { id } = await params;
    const plan = await db.reorderPlan.findUnique({
      where: { id },
      include: { originOrder: { select: { id: true, shippedAt: true } } },
    });
    if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    if (plan.status !== "held") {
      return NextResponse.json({ error: "This plan is not held, so there is nothing to release." }, { status: 409 });
    }
    if (!plan.originOrder.shippedAt) {
      return NextResponse.json({ error: "The first order has not shipped yet." }, { status: 409 });
    }

    const [outcome] = await releasePlansForOrder(plan.originOrder.id, plan.originOrder.shippedAt);
    if (!outcome?.released) {
      return NextResponse.json({ error: outcome?.error ?? "Stripe did not accept the release. Try again." }, { status: 502 });
    }
    await auditEntry(req, user, {
      action: "plan.release",
      entityType: "ReorderPlan",
      entityId: id,
      summary: `Plan ${id.slice(-8)}: released after order ${plan.originOrder.id.slice(-8)} shipped`,
    });
    return NextResponse.json({ ok: true });
  })
);
