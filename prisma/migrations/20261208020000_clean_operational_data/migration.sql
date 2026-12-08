-- تنظيف بيانات التشغيل: حذف كل الطلبات والفواتير والمدفوعات وسجلاتها.
-- الطاولات نفسها تبقى، وحالتها مشتقة من الطلبات المفتوحة؛ بلا طلبات = كلها متاحة.
-- الترتيب مهم بسبب قيود المفاتيح الأجنبية:
--   Payment → Invoice (RESTRICT)، Invoice → Order (RESTRICT)
DELETE FROM "Payment";
DELETE FROM "Invoice";
DELETE FROM "Order";
DELETE FROM "OrderSequence";
DELETE FROM "AuditLog" WHERE "entityType" IN ('Order', 'Invoice');

-- ضمان ظهور كل الطاولات في لوحة الكاشير وحالتها «متاحة».
UPDATE "DiningTable" SET "isActive" = true;
