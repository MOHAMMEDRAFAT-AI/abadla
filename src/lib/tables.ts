/** حالات الطاولة المشتقة من الطلب النشط — لا تُخزَّن كحالة واجهة قابلة للتلاعب. */
export type TableStatus = "AVAILABLE" | "OCCUPIED" | "AWAITING_PAYMENT";

export const TABLE_STATUS_LABEL: Record<TableStatus, string> = {
  AVAILABLE: "متاحة",
  OCCUPIED: "مشغولة",
  AWAITING_PAYMENT: "بانتظار الدفع"
};

export const TABLE_STATUS_HINT: Record<TableStatus, string> = {
  AVAILABLE: "لا يوجد طلب مفتوح — يمكن فتح طلب جديد",
  OCCUPIED: "يوجد طلب قيد الإنشاء أو بانتظار التأكيد",
  AWAITING_PAYMENT: "الطلب مؤكد والفاتورة جاهزة للتحصيل"
};

/**
 * الحالة المشتقة:
 * - لا طلب مفتوح → متاحة
 * - طلب بانتظار التأكيد (أو فاتورة مسودة) → مشغولة
 * - طلب مؤكد/مُسلَّم وغير مقفل → بانتظار الدفع
 */
export function deriveTableStatus(input: {
  orderStatus: string | null;
  invoiceLocked?: boolean;
}): TableStatus {
  if (!input.orderStatus) return "AVAILABLE";
  if (input.orderStatus === "PAID" || input.invoiceLocked) return "AVAILABLE";
  if (input.orderStatus === "PENDING_CONFIRMATION") return "OCCUPIED";
  return "AWAITING_PAYMENT";
}

/** حساب الإجمالي النهائي مع ضمان عدم تجاوز الخصم للمجموع الفرعي. */
export function finalTotalMinor(subtotalMinor: number, discountMinor: number): number {
  return Math.max(0, subtotalMinor - Math.max(0, Math.trunc(discountMinor)));
}

/** تحقق نقي يمكن اختباره دون قاعدة بيانات. */
export function isDiscountValid(subtotalMinor: number, discountMinor: number): boolean {
  return (
    Number.isInteger(discountMinor) &&
    discountMinor >= 0 &&
    Number.isInteger(subtotalMinor) &&
    subtotalMinor >= 0 &&
    discountMinor <= subtotalMinor
  );
}
