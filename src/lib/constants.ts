/** الصورة الافتراضية الموحّدة لكل أصناف القائمة — يمكن تغييرها من إدارة القائمة. */
export const DEFAULT_ITEM_IMAGE = "/images/plate.svg";

/** صور جاهزة يمكن اختيارها بسرعة عند تعديل صنف أو إضافته. */
export const MENU_IMAGE_OPTIONS = [
  { src: "/images/plate.svg", label: "طبق" },
  { src: "/images/shawarma.svg", label: "شاورما" },
  { src: "/images/broast.svg", label: "بروست" },
  { src: "/images/fries.svg", label: "بطاطس" },
  { src: "/images/salad.svg", label: "سلطة" },
  { src: "/images/drink.svg", label: "مشروب" },
  { src: "/images/dessert.svg", label: "حلويات" }
] as const;

export const ORDER_STATUS = {
  PENDING: "PENDING_CONFIRMATION",
  CONFIRMED: "CONFIRMED",
  DELIVERED: "DELIVERED",
  PAID: "PAID"
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING_CONFIRMATION: "بانتظار التأكيد",
  CONFIRMED: "تم التأكيد",
  DELIVERED: "تم التسليم",
  PAID: "تم الدفع"
};

export const ORDER_STATUS_SHORT: Record<string, string> = {
  PENDING_CONFIRMATION: "جديد",
  CONFIRMED: "مؤكد",
  DELIVERED: "مُسلَّم",
  PAID: "مدفوع"
};

/** الحالات التي تبقى فيها الفاتورة مفتوحة للتعديل والإضافة. */
export const EDITABLE_ORDER_STATUSES: string[] = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.DELIVERED
];

/** الحالات التي يستطيع الزبون إضافة أصناف جديدة إليها. */
export const CUSTOMER_ADDITION_STATUSES: string[] = [
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.DELIVERED
];

export const ORDER_CHANNEL = {
  DINE_IN: "DINE_IN",
  DELIVERY: "DELIVERY"
} as const;

export type OrderChannel = (typeof ORDER_CHANNEL)[keyof typeof ORDER_CHANNEL];

export const DELIVERY_STATUS = {
  PENDING: "PENDING",
  IN_PROGRESS: "IN_PROGRESS",
  DELIVERED: "DELIVERED"
} as const;

export type DeliveryStatus = (typeof DELIVERY_STATUS)[keyof typeof DELIVERY_STATUS];

export const DELIVERY_STATUS_LABEL: Record<string, string> = {
  PENDING: "طلب توصيل جديد",
  IN_PROGRESS: "قيد التجهيز",
  DELIVERED: "تم التسليم"
};

export const PAYMENT_STATUS = {
  UNPAID: "UNPAID",
  PAID: "PAID",
  FAILED: "FAILED"
} as const;

export const INVOICE_STATUS = {
  DRAFT: "DRAFT",
  ISSUED: "ISSUED"
} as const;

export const PERMISSIONS = {
  ORDER_READ: "order:read",
  ORDER_CONFIRM: "order:confirm",
  ORDER_DELIVER: "order:deliver",
  INVOICE_EDIT: "invoice:edit",
  INVOICE_PRINT: "invoice:print",
  CATALOG_MANAGE: "catalog:manage",
  USER_MANAGE: "user:manage",
  REPORT_VIEW: "report:view",
  FINANCE_VIEW: "finance:view",
  FINANCE_CASH: "finance:cash",
  FINANCE_EXPENSE: "finance:expense",
  FINANCE_EXPENSE_APPROVE: "finance:expense:approve",
  FINANCE_MANAGE: "finance:manage",
  FINANCE_CLOSE: "finance:close",
  FINANCE_REFUND: "finance:refund",
  FINANCE_ADJUST: "finance:adjust"
} as const;

export const ROLE = {
  ADMIN: "ADMIN",
  CASHIER: "CASHIER"
} as const;

export const PERMISSION_GROUPS: { key: string; name: string }[] = [
  { key: "orders", name: "الطلبات" },
  { key: "invoices", name: "الفواتير" },
  { key: "catalog", name: "قائمة الطعام" },
  { key: "finance", name: "الإدارة المالية" },
  { key: "users", name: "المستخدمون" },
  { key: "reports", name: "التقارير" }
];
