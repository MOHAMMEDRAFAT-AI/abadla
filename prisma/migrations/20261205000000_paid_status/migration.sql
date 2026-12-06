-- حالة الدفع وإضافات الزبون
ALTER TABLE "Order"
  ADD COLUMN "paidAt" TIMESTAMP(3),
  ADD COLUMN "paidByUserId" TEXT,
  ADD COLUMN "pendingAdditionCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "pendingAdditionAt" TIMESTAMP(3);

ALTER TABLE "Invoice" ADD COLUMN "paidAt" TIMESTAMP(3);

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_paidByUserId_fkey"
  FOREIGN KEY ("paidByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
