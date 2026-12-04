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
  DELIVERED: "DELIVERED"
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING_CONFIRMATION: "بانتظار التأكيد",
  CONFIRMED: "تم التأكيد",
  DELIVERED: "تم التسليم"
};

export const ORDER_STATUS_SHORT: Record<string, string> = {
  PENDING_CONFIRMATION: "جديد",
  CONFIRMED: "مؤكد",
  DELIVERED: "مُسلَّم"
};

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
  REPORT_VIEW: "report:view"
} as const;

export const ROLE = {
  ADMIN: "ADMIN",
  CASHIER: "CASHIER"
} as const;

export const PERMISSION_GROUPS: { key: string; name: string }[] = [
  { key: "orders", name: "الطلبات" },
  { key: "invoices", name: "الفواتير" },
  { key: "catalog", name: "قائمة الطعام" },
  { key: "users", name: "المستخدمون" },
  { key: "reports", name: "التقارير" }
];
