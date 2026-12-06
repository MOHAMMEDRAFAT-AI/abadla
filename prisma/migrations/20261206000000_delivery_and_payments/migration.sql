-- دعم طلبات التوصيل والدفع الإلكتروني (جوّال باي)
ALTER TABLE "Order"
  ALTER COLUMN "tableId" DROP NOT NULL,
  ADD COLUMN "channel" TEXT NOT NULL DEFAULT 'DINE_IN',
  ADD COLUMN "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN "deliveryName" TEXT,
  ADD COLUMN "deliveryPhone" TEXT,
  ADD COLUMN "deliveryAddress" TEXT,
  ADD COLUMN "deliveryStatus" TEXT,
  ADD COLUMN "driverName" TEXT,
  ADD COLUMN "deliveryStartedAt" TIMESTAMP(3),
  ADD COLUMN "deliveryOutAt" TIMESTAMP(3),
  ADD COLUMN "deliveryCompletedAt" TIMESTAMP(3);

CREATE INDEX "Order_branchId_channel_deliveryStatus_idx"
  ON "Order"("branchId", "channel", "deliveryStatus");

ALTER TABLE "Payment"
  ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'CASH',
  ADD COLUMN "externalRef" TEXT,
  ADD COLUMN "rawResponse" TEXT;
