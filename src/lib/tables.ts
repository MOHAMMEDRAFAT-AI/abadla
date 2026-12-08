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

/** أنواع التنبيهات التي تعني أن طاولة تحتاج تدخّل الكاشير الآن. */
export type TableInterventionKind =
  | "ADDITIONS_PENDING"
  | "AWAITING_CONFIRMATION"
  | "AWAITING_DELIVERY"
  | "AWAITING_PAYMENT";

export const TABLE_INTERVENTION_LABEL: Record<TableInterventionKind, string> = {
  ADDITIONS_PENDING: "إضافات بانتظار التأكيد",
  AWAITING_CONFIRMATION: "طلب دون تجهيز",
  AWAITING_DELIVERY: "طلب لم يُسلَّم",
  AWAITING_PAYMENT: "طلب لم يُدفع"
};

/** ترتيب الأولوية عند وجود أكثر من تنبيه على الطلب نفسه. */
export const TABLE_INTERVENTION_PRIORITY: TableInterventionKind[] = [
  "ADDITIONS_PENDING",
  "AWAITING_CONFIRMATION",
  "AWAITING_DELIVERY",
  "AWAITING_PAYMENT"
];

/** الحدود الزمنية بالدقائق، محسوبة من آخر تفاعل على الطلب. */
export const TABLE_INTERVENTION_THRESHOLD_MINUTES: Record<TableInterventionKind, number> = {
  ADDITIONS_PENDING: 5,
  AWAITING_CONFIRMATION: 5,
  AWAITING_DELIVERY: 20,
  AWAITING_PAYMENT: 90
};

export type TableInterventionInput = {
  status: string;
  pendingAdditionCount?: number;
  createdAt: Date | string;
  confirmedAt?: Date | string | null;
  deliveredAt?: Date | string | null;
  pendingAdditionAt?: Date | string | null;
  orderUpdatedAt?: Date | string | null;
  invoiceUpdatedAt?: Date | string | null;
  paidAt?: Date | string | null;
  now?: Date;
};

export type TableInterventionAssessment = {
  kinds: TableInterventionKind[];
  primary: TableInterventionKind | null;
  lastActivityAt: Date;
  minutesSinceActivity: number;
  minutesByKind: Partial<Record<TableInterventionKind, number>>;
};

function timeOf(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

/**
 * يحدد ما إذا كانت الطاولة تحتاج تدخلاً الآن، والوقت محسوب من آخر تفاعل:
 * إنشاء الطلب، تأكيده، تسليمه، إضافة أصناف له، تعديل فاتورته، أو دفعه.
 */
export function assessTableIntervention(input: TableInterventionInput): TableInterventionAssessment {
  const now = input.now ?? new Date();
  const lastTime =
    Math.max(
      ...[
        input.createdAt,
        input.confirmedAt,
        input.deliveredAt,
        input.pendingAdditionAt,
        input.orderUpdatedAt,
        input.invoiceUpdatedAt,
        input.paidAt
      ]
        .map(timeOf)
        .filter((time): time is number => time !== null)
    ) || now.getTime();

  const lastActivityAt = new Date(lastTime);
  const minutesSinceActivity = Math.max(
    0,
    Math.floor((now.getTime() - lastTime) / 60000)
  );

  const kinds: TableInterventionKind[] = [];
  const minutesByKind: Partial<Record<TableInterventionKind, number>> = {};

  if ((input.pendingAdditionCount ?? 0) > 0) {
    const additionTime = timeOf(input.pendingAdditionAt) ?? lastTime;
    const minutes = Math.max(0, Math.floor((now.getTime() - additionTime) / 60000));
    if (minutes >= TABLE_INTERVENTION_THRESHOLD_MINUTES.ADDITIONS_PENDING) {
      kinds.push("ADDITIONS_PENDING");
      minutesByKind.ADDITIONS_PENDING = minutes;
    }
  }

  if (
    input.status === "PENDING_CONFIRMATION" &&
    minutesSinceActivity >= TABLE_INTERVENTION_THRESHOLD_MINUTES.AWAITING_CONFIRMATION
  ) {
    kinds.push("AWAITING_CONFIRMATION");
    minutesByKind.AWAITING_CONFIRMATION = minutesSinceActivity;
  }

  if (
    input.status === "CONFIRMED" &&
    minutesSinceActivity >= TABLE_INTERVENTION_THRESHOLD_MINUTES.AWAITING_DELIVERY
  ) {
    kinds.push("AWAITING_DELIVERY");
    minutesByKind.AWAITING_DELIVERY = minutesSinceActivity;
  }

  if (
    (input.status === "CONFIRMED" || input.status === "DELIVERED") &&
    minutesSinceActivity >= TABLE_INTERVENTION_THRESHOLD_MINUTES.AWAITING_PAYMENT
  ) {
    kinds.push("AWAITING_PAYMENT");
    minutesByKind.AWAITING_PAYMENT = minutesSinceActivity;
  }

  kinds.sort(
    (a, b) => TABLE_INTERVENTION_PRIORITY.indexOf(a) - TABLE_INTERVENTION_PRIORITY.indexOf(b)
  );

  return {
    kinds,
    primary: kinds[0] ?? null,
    lastActivityAt,
    minutesSinceActivity,
    minutesByKind
  };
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
