/**
 * بيانات الإدارة المالية الافتراضية — تُستخدم من prisma/seed.mjs.
 * المفاتيح ثابتة حتى تُبنى التقارير عليها، والأسماء قابلة للتعديل من الإعدادات.
 */

export const DEFAULT_PAYMENT_METHODS = [
  { key: "CASH", name: "نقدي", kind: "CASH", isCash: true, sortOrder: 10 },
  { key: "PALESTINE_BANK", name: "بنك فلسطين", kind: "ELECTRONIC", isCash: false, sortOrder: 20 },
  { key: "JAWWAL_PAY", name: "جوال بي", kind: "ELECTRONIC", isCash: false, sortOrder: 30 },
  { key: "PALPAY", name: "بال بي", kind: "ELECTRONIC", isCash: false, sortOrder: 40 },
  { key: "CARD", name: "بطاقة", kind: "ELECTRONIC", isCash: false, sortOrder: 50 }
];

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
];
