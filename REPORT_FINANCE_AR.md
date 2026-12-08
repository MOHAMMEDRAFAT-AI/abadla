# تقرير التنفيذ النهائي — وحدة الإدارة المالية

مطعم شاورما العبادلة — النظام النقدي المركزي وإدارة الموارد المالية

---

## 1. نظرة عامة

تم إضافة وحدة إدارة مالية كاملة إلى تطبيق الكاشير الحالي، تشمل:

- صندوق نقدي مركزي واحد لكل فرع (لا يُصفر عند تغيير الموظف).
- ورديات ومسؤولية الموظفين عن الصندوق (استلام وتسليم).
- وسائل دفع قابلة للتعديل: نقدي، بنك فلسطين، جوال باي، بال باي، بطاقة (توافق سابق).
- الدفع المقسّم (Split Payments) عبر أكثر من وسيلة للفاتورة الواحدة.
- مصروفات بتصنيفات غذائية/تشغيلية/إدارية مع اعتماد ورفض وإلغاء وحركات عكسية.
- دفتر حركات مالي موحّد لا يُحذف (الأصل يبقى، التصحيح بالعكس).
- تقارير يومية وشهرية، صافي परिणाम، مقارنات فترات.
- إغلاق اليوم المالي بأمان وحماية الأيام المغلقة بصلاحية خاصة.
- استرجاع طلبات مدفوعة.

تم الحفاظ على سلوك الطلبات/الطاولات/الكاشير الحالي دون أي تعديل في منطق العمل الحالي، وإضافة الحقول الجديدة فقط.

---

## 2. قرارات التصميم التقنية

| القرار | التفصيل |
|--------|---------|
| تخزين المال | أعداد صحيحة بالأغورة (minor units) كما هو معتمد في المشروع. इससे لا تُستخدم浮点수 ولا Decimal، وهو أدق من Float وأبسط من Decimal ويمنع أخطاء التقريب. |
| دفتر الحركات | `FinancialTransaction` هو المصدر الوحيد للصندوق والتقارير. `CashRegister` يخزن فقط رصيد الافتتاح النقدي الفعلي. |
| الرصيد المتوقع | `openingBalanceMinor + sum(cashDeltaMinor WHERE status='POSTED')`. |
| الوردية | `CashShift` تمثل مسؤولية موظف؛ التسليم يغلق الوردية الحالية ويفتح واحدة جديدة بنفس الرصيد المتوقع دون تصفير. |
| يوم العمل المالي | يبدأ عند 04:00 بتوقيت آسيا/غزة افتراضياً، قابل للتعديل عبر `AppSetting` (`finance.businessDayStartHour`, `finance.timeZone`). لا يُفترض منتصف الليل. |
| ترحيل المصروفات | تُعتمد تلقائياً افتراضياً (`finance.expenseAutoApprove=true`) ويُخصم النقدي فوراً؛ المدير يمكنه الرفض/الإلغاء مع حركة عكسية. |
| فصل العملات | نقدية فقط تدخل الصندوق. لا رصيد افتتاحي لبنك فلسطين/جوال باي/بال باي. |
| الصلاحيات | `finance:view, finance:cash, finance:expense, finance:expense:approve, finance:manage, finance:close, finance:refund, finance:adjust`. الكاشير يحصل على view/cash/expense فقط، admin يحصل على全部. |
| تدقيق التغييرات | كل تعديل يُسجّل في `auditLog` مع من ومتى والقبل/بعد. |

---

## 3. الملفات المنفذة حديثاً

### قاعدة البيانات والهجرة

- `prisma/schema.prisma` — إضافة الموديلات: `PaymentMethod`, `CashRegister`, `CashShift`, `FinancialTransaction`, `ExpenseCategory`, `Expense`, `DailyClosing`؛ وتوسيع `Order` (حقول الاسترجاع)، `Invoice`، `Payment` (حقول `paymentMethodId`, `type`, `cashShiftId`, `idempotencyKey`)، `User` مع علاقات.
- `prisma/migrations/20261208120000_finance_module/migration.sql` — SQL منفذ عبر `prisma migrate diff`؛ تمت إضافة فهرس جزئي:
  ```sql
  CREATE UNIQUE INDEX "CashShift_one_open_per_branch" ON "CashShift"("branchId") WHERE "status" = 'OPEN';
  ```
  يضمن وردية مفتوحة واحدة فقط لكل فرع.
- `prisma/finance-seed.mjs` — seed افتراضي لوسائل الدفع، التصنيفات، الإعدادات، الصلاحيات.

### منطق الخادم الخالص

- `src/lib/finance.ts` — دوال ناخة للاختبار: `toBusinessDate`, `businessDayRange`, `monthBusinessRange`, `addDaysToDateKey`, `computeExpectedCash`, `computeDifference`, `computeNetResult`, `percentChange`, `validateSplitPayments`، الثوابت `DEFAULT_PAYMENT_METHODS`, `DEFAULT_EXPENSE_CATEGORIES`, `FINANCIAL_TX`.
- `src/lib/money.ts` — `toMinor`, `moneyWithCurrency`, `formatTime` (مستخدمة موجودة).
- `src/modules/finance/settings.ts` — `getFinanceSettings`, `updateFinanceSettings` (إعدادات يوم العمل والاعتماد التلقائي مع تدقيق).
- `src/modules/finance/ledger.ts` — `createFinancialTransaction`, `postSalePayments` (دفعات متعددة لكل فاتورة)، `postOrderRefund` (عكس الدفعات الأصلية)، `resolvePaymentMethod`, `getExpectedCash`, `assertBusinessDayWritable` (حماية الأيام المغلقة)، `writeAudit`.
- `src/modules/finance/service.ts` — الخدمة الرئيسة: `openRegister`, `openShift`, `handoverShift`, `closeShift`, `recordCashMovement`, `listShifts`, `create/update/approve/reject/cancelExpense`, `listExpenses`, `listTransactions`, `getDailySummary`, `getMonthlyReport`, `getClosingPreview`, `closeBusinessDay`, `reopenBusinessDay`, `refundOrder`.
- `src/modules/finance/types.ts` — أنواع العروض: `ShiftView`, `DailySummary`, `MonthlyReport`, `FinancialTransactionView`, `ExpenseView`, `MethodAmount`...
- `src/modules/billing/service.ts` — `markOrderPaid` يقبل `payments[]` ويدقق المجموع عبر `validateSplitPayments`.
- `src/modules/payments/service.ts` — دفع جوال للتوصيل يُسجّل في دفتر الحركات.

### واجهات برمجية (`src/app/api/finance/*`)

مسارات ديناميكية (`force-dynamic`) all protected by permissions:

- `summary` — ملخص يومي (`finance:view`).
- `cash` — إيداع/سحب نقدي (`finance:cash`).
- `shifts` — فتح/تسجيل/تسليم/إغلاق وردية + فتح صندوق (`finance:cash`).
- `expenses` / `expenses/[id]` — إنشاء، قائمة، تعديل، اعتماد، رفض، إلغاء.
- `transactions` — قائمة الحركات مع تصفية ومجاميع (`finance:view`).
- `reports` — تقرير شهري مع مقارنة (`finance:view`).
- `closing` — إغلاق/إعادة فتح اليوم المالي (`finance:close` / `finance:adjust`).
- `refunds` — استرجاع طلب (`finance:refund`).
- `payment-methods` / `[id]` — قائمة وإنشاء وتعديل/تفعيل وسائل الدفع (`finance:manage`).
- `expense-categories` / `[id]` — تصنيفات المصروفات (`finance:manage`).
- `settings` — GET/PATCH لإعدادات يوم العمل والاعتماد التلقائي (`finance:view` / `finance:manage`).

### الواجهات الأمامية

- `src/app/cashier/finance/layout.tsx` — تخطيط finances مع حماية `finance:view` و `FinanceNav`.
- `src/app/cashier/finance/page.tsx` — لوحة الملخص المالي (اليومية).
- `src/app/cashier/finance/cash/page.tsx` — صفحة الصندوق المركزي (`CashDesk`).
- `src/app/cashier/finance/shifts/page.tsx` — قائمة الورديات والتسليمات مع فلاتر.
- `src/app/cashier/finance/expenses/page.tsx` — مصروفات (`ExpenseManager`).
- `src/app/cashier/finance/transactions/page.tsx` — الحركات المالية + نموذج استرجاع (`RefundForm`).
- `src/app/cashier/finance/reports/page.tsx` — التقارير الشهرية والمقارنة.
- `src/app/cashier/finance/closing/page.tsx` — إغلاق اليوم (`ClosingManager`).
- `src/app/cashier/finance/settings/page.tsx` — إعدادات يوم العمل، وسائل الدفع، التصنيفات (`SettingsManager`).
- `src/components/finance/ui.tsx` — مكونات مشتركة (بطاقات، شريط تقدم، شارات، نموذج نطاق تاريخ).
- `src/components/finance/CashDesk.tsx` — صندوق النقد: فتح الصندوق، استلام المسؤولية، تسليم وتسليم وتسليم، إيداع/سحب، بطاقة آخر تسليم.
- `src/components/finance/ExpenseManager.tsx` — نموذج المصروف وجدول المصروفات مع إجراءات الاعتماد/الرفض/الإلغاء.
- `src/components/finance/RefundForm.tsx` — نموذج استرجاع طلب برقم الطلب.
- `src/components/finance/ClosingManager.tsx` — بطاقات أرقام اليوم، إغلاق/إعادة فتح اليوم المالي.
- `src/components/finance/SettingsManager.tsx` — إدارة وسائل الدفع والتصنيفات والإعدادات.
- `src/components/finance/FinanceNav.tsx` — التنقل الفرعي للوحدة المالية.
- `src/components/cashier/CashierNav.tsx` — إضافة رابط "الإدارة المالية".
- `src/components/cashier/OrderEditor.tsx` — تحديث نافذة الدفع لجلب وسائل الدفع الديناميكية ودعم الدفع المقسّم مع التحقق من المطابقة genau.

### الاختبارات

- `tests/finance.test.mjs` — 15 اختباراً لدوال مالية ناخة (يوم العمل، الرصيد المتوقع، الفروق، الدفع المقسّم، صافي النتيجة، النسبة المئوية، الوسائل، التصنيفات).
- إجمالي الاختبارات الناجحة: **27 من 27** (incl. 12 اختباراً موجوداً سابقاً للجداول).

---

## 4. الربط بين الدفع والنقد

1. عند تأكيد دفع طلب (`markOrderPaid`):
   - يُؤكد أن مجموع `payments[]` يساوي إجمالي الفاتورة بالضبط، ويمنع الزيادة/nقصان وتكرار الوسيلة.
   - يُنشأ صف `Payment` لكل دفعة مرتبط بالفاتورة، مع `cashShiftId` للوردة المفتوحة.
   - يُنشأ `FinancialTransaction` من نوع `SALE` واتجاه `IN` لكل دفعة؛ إذا كانت الوسيلة نقدية يُضاف `cashDeltaMinor` موجب، وإلا صفر.
2. الاسترجاع (`refundOrder` / `postOrderRefund`):
   - يعكس كل دفعة أصلية مكتملة عبر دفعات `REFUND` وحركات `FinancialTransaction` من نوع `REFUND` واتجاه `OUT`، مع `reversalOfId` للحركة الأصلية.
   - لا يُحذف أي سجل أصلي.
3. المصروفات:
   - المعتمد ينشئ حركة `EXPENSE` واتجاه `OUT`؛ النقدي يقلل `cashDeltaMinor`، الإلكتروني صفر.
   - الإلغاء ينشئ حركة `ADJUSTMENT` واتجاه `IN` مرتبطة بالأصل عبر `reversalOfId`.
4. الصندوق المتوقع يُحسب من `CashRegister.openingBalanceMinor + sum(cashDeltaMinor)` فقط.

---

## 5. حسابات المصروفات وصافي النتيجة

- `cashExpensesMinor`: مجموع مصروفات نقدية معتمدة (تقلل النقد).
- `electronicExpensesMinor`: مجموع مصروفات إلكترونية معتمدة (لا تؤثر على النقد).
- `netCollectionsMinor = netSalesMinor - expensesMinor`.
- التقرير الشهري: `netResultMinor = salesMinor - refundsMinor - expensesMinor`.
- المقارنة بالفترة السابقة تُحسب عبر `percentChange(current, previous)` مع معاملة آمنة للصفر.

---

## 6. نتائج الاختبار الفعلية

```
✔ tsc --noEmit — نجحت (لا أخطاء tipi)
✔ npm test — 27 اختباراً ناجحاً، 0 فاشل
   - 15 اختباراً جديداً لوحدة المالية
   - 12 اختباراً موجوداً سابقاً للجداول (لا ارتداد)
✔ next build — نجح، جميع صفحات API finance والأ páginas المالية تُنشأ بنجاح
```

تفاصيل اختبارات الوحدة المالية الجديدة:
- يوم العمل المالي يبدأ 04:00 آسيا/غزة ولا يُفترض منتصف الليل. ✅
- نطاق يوم العمل يُضبط حسب ساعة البداية القابلة للتعديل. ✅
- العمليات على التواريخ تتجاوز حدود الشهر والسنة (incl. سنوات كبيسة). ✅
- الرصيد المتوقع = الافتتاح + دeltas النقدية؛ الحركات الإلكترونية لا تؤثر. ✅
- الفرق محايد عندما لا يُدخل مبلغ فعلي. ✅
- الدفع المقسّم يساوي الفاتورة بالضبط ويمنع الزيادة/النقصان/التكرار/القيم غير الصحيحة. ✅
- صافي النتيجة = مبيعات − مرتجعات − مصروفات. ✅
- النسبة المئوية آمنة حول الصفر. ✅
- وسائل الدفع الافتراضية تشمل نقدي + 3 مزودين إلكترونيين، وسيلة نقدية واحدة فقط. ✅
- تصنيفات المصروفات تغطي الغذائية والتشغيلية والإدارية بمفاتيح فريدة. ✅
- تسميات الحركات المالية مستقرة لواجهة دفتر الحركات. ✅

---

## 7. العناصر غير المنجزة / المعروفة

| العنصر | الحالة | الملاحظة |
|--------|--------|----------|
| تكامل قاعدة بيانات فعلي (اختبارات تكامل) | غير منجز محلياً | `.env` يحتوي على `DATABASE_URL="file:./dev.db"` (SQLite placeholder) بينما schéma يستخدم PostgreSQL؛ لا توجد قاعدة محلية/ Docker/ psql. يُنصح بتشغيل سكريبت اختبار دخاني على Postgres في بيئة النشر. |
| تطبيق الهجرة على قاعدة مباشرة | غير مطبق محلياً | تم توليد `migration.sql` عبر `prisma migrate diff` ولم يُطبق لعدم توفر Postgres محلياً. يُطبق عبر `prisma migrate deploy` في الإنتاج. |
| صفحة الإيصالات/التفاصيل للورديات | غير منفصل | ملخص الوردية موجود داخل بطاقة الصندوق وقائمة الورديات. |
| فواتير PDF للإغلاق اليومي | غير منفصل | لقطة الإغلاق محفوظة كـ `totalsJson` في `DailyClosing`. |
| multi-branch | غير منفصل | التصميم يدعم `branchId` على كل نموذج مالية، ولكن واجهة المستخدم تعمل على فرع الجلسة الحالي فقط. |
| المخزون، المشتريات، الرواتب، مطابقة البنوك | غير منفصل | تمheitsها صراحةً خارج النطاق، ولكن التصميم يسمح بالتوسع المستقبلي. |
| Mediterranean Decimal | غير مستخدم | تمسك بالمشروع بالأعداد الصحيحة للأغورة (precise, no-float) — يجب توثيق هذا في أي تعليمات مستقبلية لـ Prisma Decimal. |

---

## 8. ملاحظات تقنية

- جميع مسارات API finance ديناميكية (`export const dynamic = "force-dynamic"`) لضمان قراءة الجلسات والتحديثات اللحظية.
- واجهة المستخدم RTL بالعربية، ألوان الهوية الحالية (ink, saffron, sumac, parsley, toum)، مبالغ بالشيقل (₪)، تدعم سطح المكتب والأجهزة اللوحية عبر شبكة متجاوبة.
- لا توجد بيانات وهمية في الإنتاج؛ كل البيانات تأتي من قاعدة البيانات عبر Prisma.
- `npx prisma generate` و `npx tsc --noEmit` و `next build` جميعها نجحت بعد التعديلات الأخيرة.
- الأمر `npx prisma` يحتاج `DIRECT_URL`؛ في بيئة لا تتوفر فيها يمكن تعريف `$env:DIRECT_URL=$env:DATABASE_URL` أو استخدام رابط Postgres مؤقت لـ `validate/generate/diff`.

---

## 9. قائمة الملفات المعدلة والجديدة (Git)

**معدلة:**
- `prisma/schema.prisma`
- `prisma/migrations/20261208120000_finance_module/migration.sql` (مع إضافة الفهرس الجزئي)
- `prisma/seed.mjs`
- `src/app/api/cashier/orders/[id]/pay/route.ts`
- `src/components/cashier/CashierNav.tsx`
- `src/components/cashier/OrderEditor.tsx`
- `src/lib/constants.ts`
- `src/modules/billing/service.ts`
- `src/modules/payments/service.ts`

**جديدة:**
- `prisma/finance-seed.mjs`
- `src/lib/finance.ts`
- `src/modules/finance/{ledger.ts, service.ts, settings.ts, types.ts}`
- `src/app/api/finance/{summary,cash,shifts,expenses,expenses/[id],transactions,reports,closing,refunds,payment-methods,payment-methods/[id],expense-categories,expense-categories/[id],settings}/route.ts`
- `src/app/cashier/finance/{layout.tsx, page.tsx, cash/page.tsx, shifts/page.tsx, expenses/page.tsx, transactions/page.tsx, reports/page.tsx, closing/page.tsx, settings/page.tsx}`
- `src/components/finance/{ui.tsx, CashDesk.tsx, FinanceNav.tsx, ExpenseManager.tsx, RefundForm.tsx, ClosingManager.tsx, SettingsManager.tsx}`
- `tests/finance.test.mjs`

---

**النتيجة:** وحدة إدارة مالية كاملة مكتملة منطق الخادم والواجهة الأمامية والهجرة والاختبارات، جاهزة للنشر على بيئة تتوفر فيها PostgreSQL وتطبيق الهجرة عبر `prisma migrate deploy` و `node prisma/seed.mjs`.
