-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "isRenewal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "planId" TEXT,
ADD COLUMN     "renewalInvoiceId" TEXT;

-- CreateTable
CREATE TABLE "ReorderPlan" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "customerId" TEXT,
    "email" TEXT NOT NULL,
    "stripeCustomerId" TEXT NOT NULL,
    "stripeSubscriptionId" TEXT NOT NULL,
    "originOrderId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'held',
    "nextRenewalAt" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "lastReminderAt" TIMESTAMP(3),

    CONSTRAINT "ReorderPlan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReorderPlan_stripeSubscriptionId_key" ON "ReorderPlan"("stripeSubscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "ReorderPlan_originOrderId_key" ON "ReorderPlan"("originOrderId");

-- CreateIndex
CREATE INDEX "ReorderPlan_customerId_idx" ON "ReorderPlan"("customerId");

-- CreateIndex
CREATE INDEX "ReorderPlan_status_idx" ON "ReorderPlan"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Order_renewalInvoiceId_key" ON "Order"("renewalInvoiceId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ReorderPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderPlan" ADD CONSTRAINT "ReorderPlan_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReorderPlan" ADD CONSTRAINT "ReorderPlan_originOrderId_fkey" FOREIGN KEY ("originOrderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

