-- إضافة رمز متابعة طلب التوصيل (4 أرقام، مشفر) إلى جدول الطلبات
ALTER TABLE "Order" ADD COLUMN "deliveryPinHash" TEXT;
