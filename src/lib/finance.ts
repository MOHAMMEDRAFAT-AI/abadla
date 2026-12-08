/**
 * منطق مالي نقي (بدون قاعدة بيانات) — يمكن اختباره مباشرة.
 *
 * المال يُخزَّن كأعداد صحيحة بالأغورة (minor units) كما هو معتمد في المشروع.
 * هذا أدق من Float وأبسط من Decimal، ويمنع أخطاء التقريب تماماً.
 */

export const FINANCE_TIME_ZONE = "Asia/Gaza";
export const DEFAULT_BUSINESS_DAY_START_HOUR = 4;

export const PAYMENT_METHOD_KIND = {
  CASH: "CASH",
  ELECTRONIC: "ELECTRONIC"
} as const;

export const CASH_METHOD_KEY = "CASH";

/** وسائل الدفع الافتراضية — تُزرع مرة واحدة وتبقى قابلة للتعديل من الإعدادات. */
export const DEFAULT_PAYMENT_METHODS = [
  { key: "CASH", name: "نقدي", kind: "CASH", isCash: true, sortOrder: 10 },
  { key: "PALESTINE_BANK", name: "بنك فلسطين", kind: "ELECTRONIC", isCash: false, sortOrder: 20 },
  { key: "JAWWAL_PAY", name: "جوال بي", kind: "ELECTRONIC", isCash: false, sortOrder: 30 },
  { key: "PALPAY", name: "بال بي", kind: "ELECTRONIC", isCash: false, sortOrder: 40 },
  // وسيلة متوافقة مع الدفعات القديمة (CARD) — يمكن إخفاؤها لاحقاً من الإعدادات.
  { key: "CARD", name: "بطاقة", kind: "ELECTRONIC", isCash: false, sortOrder: 50 }
] as const;

export const EXPENSE_GROUP = {
  FOOD: "FOOD",
  OPERATIONAL: "OPERATIONAL",
  ADMIN: "ADMIN"
} as const;

export const EXPENSE_GROUP_LABEL: Record<string, string> = {
  FOOD: "المواد الغذائية والمواد الخام",
  OPERATIONAL: "المصروفات التشغيلية",
  ADMIN: "المصروفات الإدارية"
};

/** تصنيفات ابتدائية — كل تصنيف مفتاح ثابت قابل لإعادة التسمية دون كسر التقارير. */
export const DEFAULT_EXPENSE_CATEGORIES = [
  { key: "MEAT", name: "اللحوم", group: "FOOD", sortOrder: 10 },
  { key: "CHICKEN", name: "الدجاج", group: "FOOD", sortOrder: 20 },
  { key: "VEGETABLES", name: "الخضار", group: "FOOD", sortOrder: 30 },
  { key: "BREAD", name: "الخبز", group: "FOOD", sortOrder: 40 },
  { key: "POTATOES", name: "البطاطا", group: "FOOD", sortOrder: 50 },
  { key: "OILS", name: "الزيوت", group: "FOOD", sortOrder: 60 },
  { key: "SAUCES", name: "الصلصات", group: "FOOD", sortOrder: 70 },
  { key: "SPICES", name: "البهارات", group: "FOOD", sortOrder: 80 },
  { key: "BEVERAGES", name: "المشروبات", group: "FOOD", sortOrder: 90 },
  { key: "FOOD_OTHER", name: "مواد غذائية أخرى", group: "FOOD", sortOrder: 100 },

  { key: "ELECTRICITY", name: "الكهرباء", group: "OPERATIONAL", sortOrder: 110 },
  { key: "WATER", name: "المياه", group: "OPERATIONAL", sortOrder: 120 },
  { key: "GAS", name: "الغاز", group: "OPERATIONAL", sortOrder: 130 },
  { key: "INTERNET", name: "الإنترنت", group: "OPERATIONAL", sortOrder: 140 },
  { key: "FUEL", name: "الوقود", group: "OPERATIONAL", sortOrder: 150 },
  { key: "CLEANING", name: "مواد التنظيف", group: "OPERATIONAL", sortOrder: 160 },
  { key: "PACKAGING", name: "الأكياس ومواد التغليف", group: "OPERATIONAL", sortOrder: 170 },
  { key: "MAINTENANCE", name: "الصيانة", group: "OPERATIONAL", sortOrder: 180 },
  { key: "SUPPLIES", name: "مستلزمات المطعم", group: "OPERATIONAL", sortOrder: 190 },

  { key: "SALARIES", name: "الرواتب", group: "ADMIN", sortOrder: 200 },
  { key: "RENT", name: "الإيجار", group: "ADMIN", sortOrder: 210 },
  { key: "TELECOM", name: "الاتصالات", group: "ADMIN", sortOrder: 220 },
  { key: "FEES", name: "الرسوم", group: "ADMIN", sortOrder: 230 },
  { key: "ADMIN_OTHER", name: "مصروفات إدارية أخرى", group: "ADMIN", sortOrder: 240 }
] as const;

export const FINANCIAL_TX = {
  SALE: "SALE",
  REFUND: "REFUND",
  EXPENSE: "EXPENSE",
  CASH_DEPOSIT: "CASH_DEPOSIT",
  CASH_WITHDRAWAL: "CASH_WITHDRAWAL",
  ADJUSTMENT: "ADJUSTMENT",
  OPENING: "OPENING"
} as const;

export type FinancialTxType = (typeof FINANCIAL_TX)[keyof typeof FINANCIAL_TX];

export const FINANCIAL_TX_LABEL: Record<string, string> = {
  SALE: "تحصيل مبيعات",
  REFUND: "استرجاع مبلغ لزبون",
  EXPENSE: "مصروف",
  CASH_DEPOSIT: "إيداع في الصندوق",
  CASH_WITHDRAWAL: "سحب من الصندوق",
  ADJUSTMENT: "تسوية مالية",
  OPENING: "رصيد افتتاحي"
};

export const EXPENSE_STATUS_LABEL: Record<string, string> = {
  PENDING: "بانتظار الاعتماد",
  APPROVED: "معتمد",
  REJECTED: "مرفوض",
  CANCELLED: "ملغى"
};

export const SHIFT_STATUS_LABEL: Record<string, string> = {
  OPEN: "مسؤولية مفتوحة",
  CLOSED: "مسلَّم ومغلق"
};

export const CLOSING_STATUS_LABEL: Record<string, string> = {
  CLOSED: "مغلق",
  REOPENED: "أُعيد فتحه"
};

// ───────────────────────────── توقيت ويوم العمل ─────────────────────────────

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second)
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function dateKeyFromUtc(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** فرق التوقيت بين ساعة الحائط في المنطقة الزمنية و UTC بالمللي ثانية. */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** تحويل وقت حائط (سنة/شهر/يوم/ساعة) في منطقة زمنية إلى Date UTC. */
function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  timeZone: string
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, 0, 0);
  let timestamp = wall;
  // تكرار مرتين يكفي للتعامل مع تغيّر التوقيت الصيفي عند حدود اليوم.
  for (let index = 0; index < 2; index += 1) {
    timestamp = wall - timeZoneOffsetMs(new Date(timestamp), timeZone);
  }
  return new Date(timestamp);
}

/** يوم العمل المالي: يوم يبدأ عند ساعة محددة (افتراضياً 4 صباحاً بتوقيت فلسطين). */
export function toBusinessDate(
  date: Date | string | number = new Date(),
  startHour = DEFAULT_BUSINESS_DAY_START_HOUR,
  timeZone = FINANCE_TIME_ZONE
): string {
  const value = date instanceof Date ? date : new Date(date);
  const p = zonedParts(value, timeZone);
  let year = p.year;
  let month = p.month;
  let day = p.day;

  if (p.hour < startHour) {
    const previous = new Date(Date.UTC(year, month - 1, day));
    previous.setUTCDate(previous.getUTCDate() - 1);
    year = previous.getUTCFullYear();
    month = previous.getUTCMonth() + 1;
    day = previous.getUTCDate();
  }

  return dateKeyFromUtc(year, month, day);
}

/** حدود يوم العمل المالي (بداية ونهاية) كأوقات UTC. */
export function businessDayRange(
  businessDate: string,
  startHour = DEFAULT_BUSINESS_DAY_START_HOUR,
  timeZone = FINANCE_TIME_ZONE
): { start: Date; end: Date } {
  const [year, month, day] = businessDate.split("-").map(Number);
  const start = zonedWallTimeToUtc(year, month, day, startHour, timeZone);
  const next = new Date(Date.UTC(year, month - 1, day));
  next.setUTCDate(next.getUTCDate() + 1);
  const end = zonedWallTimeToUtc(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    startHour,
    timeZone
  );
  return { start, end };
}

/** يحوّل تاريخ إدخال (YYYY-MM-DD) إلى بداية يومه المالي. */
export function dateInputToBusinessDate(value: string): string {
  return value.slice(0, 10);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return dateKeyFromUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** نطاق شهر كامل (شهر بصيغة YYYY-MM) كتواريخ يوم عمل. */
export function monthBusinessRange(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    from: `${year}-${pad(monthNumber)}-01`,
    to: `${year}-${pad(monthNumber)}-${pad(lastDay)}`
  };
}

// ───────────────────────────── حسابات مالية نقية ─────────────────────────────

export function computeDifference(countedMinor: number | null | undefined, expectedMinor: number): number | null {
  if (countedMinor === null || countedMinor === undefined) return null;
  return countedMinor - expectedMinor;
}

export function computeExpectedCash(openingBalanceMinor: number, cashDeltas: number[]): number {
  return openingBalanceMinor + cashDeltas.reduce((sum, value) => sum + value, 0);
}

export type SplitPaymentInput = { method: string; amountMinor: number };

export type SplitPaymentValidation =
  | { ok: true; totalMinor: number; payments: SplitPaymentInput[] }
  | { ok: false; error: string };

/**
 * يتحقق أن مجموع الدفعات يساوي المبلغ المستحق تماماً، وأن كل دفعة صحيحة.
 * لا يسمح بدفعات زائدة أو سالبة أو بوسيلة مكررة في نفس العملية.
 */
export function validateSplitPayments(
  payments: SplitPaymentInput[],
  totalMinor: number
): SplitPaymentValidation {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) {
    return { ok: false, error: "إجمالي الفاتورة غير صالح" };
  }
  if (payments.length === 0) {
    return { ok: false, error: "أدخل دفعة واحدة على الأقل" };
  }

  const seen = new Set<string>();
  const normalized: SplitPaymentInput[] = [];
  let sum = 0;

  for (const payment of payments) {
    const method = payment.method?.trim();
    if (!method) return { ok: false, error: "وسيلة الدفع مطلوبة" };
    if (seen.has(method)) {
      return { ok: false, error: "لا يمكن تكرار وسيلة الدفع نفسها في الفاتورة" };
    }
    if (!Number.isInteger(payment.amountMinor) || payment.amountMinor <= 0) {
      return { ok: false, error: "كل دفعة يجب أن تكون مبلغاً صحيحاً أكبر من صفر" };
    }
    seen.add(method);
    normalized.push({ method, amountMinor: payment.amountMinor });
    sum += payment.amountMinor;
  }

  if (sum !== totalMinor) {
    const difference = totalMinor - sum;
    return {
      ok: false,
      error:
        difference > 0
          ? `المبلغ المتبقي غير مسدد: ${formatMinorForMessage(difference)}`
          : `المبلغ المدفوع يتجاوز المطلوب: ${formatMinorForMessage(Math.abs(difference))}`
    };
  }

  return { ok: true, totalMinor, payments: normalized };
}

function formatMinorForMessage(minor: number): string {
  return `${(minor / 100).toFixed(2)} ₪`;
}

/** صافي النتيجة التشغيلية التقديرية = المقبوضات − المرتجعات − المصروفات. */
export function computeNetResult(input: {
  salesMinor: number;
  refundsMinor: number;
  expensesMinor: number;
}): number {
  return input.salesMinor - input.refundsMinor - input.expensesMinor;
}

/** نسبة التغيير بين فترتين، مع تعامل آمن مع القسمة على صفر. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** تنسيق تاريخ يوم عمل للعرض. */
export function formatBusinessDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    dateStyle: "full",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
