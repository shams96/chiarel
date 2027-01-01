import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withRole } from "@/lib/auth";
import { withApiErrorHandling } from "@/lib/api-error";
import { PLAN_STATUS_LABEL, presentPlan } from "@/lib/admin-plans";

const MAX_TAKE = 100;

// Quarterly reorder plans, newest first. Admin and Member only: it lists customer emails
// and billing state. ?status=held|active|paused|past_due|cancelled  ?take=50 (max 100).
export const GET = withApiErrorHandling(
  withRole(["ADMIN", "MEMBER"], async (req: NextRequest) => {
    const q = req.nextUrl.searchParams;
    const take = Math.min(MAX_TAKE, Math.max(1, Number(q.get("take")) || 50));
    const status = q.get("status");
    const where = status && status in PLAN_STATUS_LABEL ? { status } : {};

    const [rows, counts] = await Promise.all([
      db.reorderPlan.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take,
        include: { originOrder: { select: { id: true, fulfilmentStatus: true, shippedAt: true } } },
      }),
      db.reorderPlan.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);
    const summary: Record<string, number> = Object.fromEntries(Object.keys(PLAN_STATUS_LABEL).map((s) => [s, 0]));
    for (const c of counts) summary[c.status] = c._count._all;
    return NextResponse.json({ summary, plans: rows.map(presentPlan) });
  })
);
