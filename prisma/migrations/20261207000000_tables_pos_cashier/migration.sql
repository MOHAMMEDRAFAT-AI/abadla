-- نقطة بيع الكاشير وإدارة الطاولات
-- 1) تتبّع منشئ الطلب (طلبات الكاشير)  2) لقطة مالية كاملة في الدفع
-- 3) ضمان على مستوى قاعدة البيانات: طلب DINE_IN واحد مفتوح لكل طاولة

ALTER TABLE "Order" ADD COLUMN "createdByUserId" TEXT;

ALTER TABLE "Payment"
  ADD COLUMN "actorUserId" TEXT,
  ADD COLUMN "subtotalMinor" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "discountMinor" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "Order_createdByUserId_idx" ON "Order"("createdByUserId");
CREATE INDEX "Payment_actorUserId_idx" ON "Payment"("actorUserId");

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_actorUserId_fkey"
  FOREIGN KEY ("actorUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- إن وُجدت بيانات قديمة فيها أكثر من طلب مفتوح للطاولة نفسها، نفشل برسالة واضحة
-- بدلاً من حذف أو تعديل بيانات تشغيلية تلقائياً.
DO $$
DECLARE
  duplicate_table TEXT;
  duplicate_count INTEGER;
BEGIN
  SELECT "tableId", count(*)
    INTO duplicate_table, duplicate_count
  FROM "Order"
  WHERE "tableId" IS NOT NULL
    AND "channel" = 'DINE_IN'
    AND "status" <> 'PAID'
  GROUP BY "tableId"
  HAVING count(*) > 1
  LIMIT 1;

  IF duplicate_table IS NOT NULL THEN
    RAISE EXCEPTION
      'لا يمكن إنشاء قيد الطاولة الواحدة: الطاولة % لديها % طلبات مفتوحة. أغلق/ادفع الطلبات المكررة ثم أعد الترحيل.',
      duplicate_table, duplicate_count;
  END IF;
END $$;

CREATE UNIQUE INDEX "Order_open_dine_in_table_key"
  ON "Order"("tableId")
  WHERE "tableId" IS NOT NULL
    AND "channel" = 'DINE_IN'
    AND "status" <> 'PAID';

-- إكمال الطاولات الناقصة حتى 25 لكل فرع نشط، دون المساس بأي طاولة موجودة.
-- الترقيم والتسميات مطابقة لبذرة المشروع، والمعرّف ثابت لتفادي التكرار.
INSERT INTO "DiningTable" ("id", "branchId", "number", "label", "isActive")
SELECT
  md5(b."id" || ':' || n::text),
  b."id",
  n,
  CASE
    WHEN n <= 12 THEN 'صالة'
    WHEN n <= 20 THEN 'طاولة عائلية'
    ELSE 'طاولة مميزة'
  END,
  true
FROM "Branch" b
CROSS JOIN generate_series(1, 25) AS n
WHERE b."isActive" = true
  AND NOT EXISTS (
    SELECT 1
    FROM "DiningTable" t
    WHERE t."branchId" = b."id" AND t."number" = n
  );
