# شاورما العبادلة — الخطة المعمارية (MVP)

> المبدأ: نبني ما نحتاجه اليوم، ونصمّم ما يسمح لنا ببناء ما نحتاجه غداً.

---

## 1. نظرة عامة على المعمارية

تطبيق ويب واحد (Modular Monolith) مبني على Next.js، مقسّم إلى وحدات منطقية معزولة، كل وحدة تملك:

```
modules/<module>/
  domain/      الأنواع + قواعد العمل النقية (بدون I/O)
  data/        الوصول لقاعدة البيانات (Repository)
  service/     حالات الاستخدام + المعاملات (Transactions)
  ui/          مكوّنات الواجهة الخاصة بالوحدة
```

**قاعدة صارمة:** الواجهة لا تلمس قاعدة البيانات ولا ORM مباشرة. كل عملية تمر عبر `service` على الخادم، وهو المسؤول الوحيد عن احتساب المبالغ والتحقق من الصلاحيات وتسجيل التدقيق.

```
الواجهة (React)
   │  Server Action / Route Handler
   ▼
الخدمة (Use Case + Transaction + RBAC + Audit)
   │
   ▼
المستودع (Prisma)
   │
   ▼
PostgreSQL / SQLite
```

### الوحدات

| الوحدة | المسؤولية | لا تعرف شيئاً عن |
|---|---|---|
| `identity` | المستخدمون، الأدوار، الصلاحيات، الجلسات | الطلبات |
| `catalog` | الأقسام، الأصناف، الخيارات، الإتاحة، الأسعار | الفواتير |
| `ordering` | إنشاء الطلب الأصلي، حالاته، متابعته | الطباعة |
| `billing` | الفاتورة، التعديل، الاحتساب، الاعتماد، القفل | واجهة الزبون |
| `payments` | كيان الدفع (هيكل فقط — غير مستخدم في MVP) | — |
| `realtime` | ناقل الأحداث + بث SSE | قواعد العمل |
| `audit` | سجل التعديلات والعمليات الحساسة | — |
| `shared` | المال، الأرقام، الوقت، النتائج، الأخطاء | — |

التواصل بين الوحدات يتم عبر خدمات/أحداث معلنة فقط (`billing` تستهلك `ordering`، لا العكس).

---

## 2. التقنيات المقترحة وأسبابها

| الطبقة | الاختيار | السبب |
|---|---|---|
| الإطار | **Next.js 15 (App Router) + TypeScript** | واجهة وخادم في مشروع واحد، Server Actions آمنة، RSC لسرعة التحميل، انتقال سلس لتطبيق أكبر |
| التنسيق | **Tailwind CSS v4** + Design Tokens | سرعة البناء مع هوية بصرية منضبطة عبر متغيرات |
| قاعدة البيانات | **Prisma ORM** — SQLite للتطوير، PostgreSQL جاهز للإنتاج | Prisma يوحّد الوصول، والترحيل إلى Postgres لا يغيّر الكود |
| المصادقة | **Auth.js (Credentials)** + bcrypt | جلسات آمنة، RBAC، قابل لإضافة مزوّدين لاحقاً |
| اللحظية | **SSE** عبر `/api/realtime/stream` + Event Bus داخلي | لا يحتاج بنية إضافية، يعمل خلف أي استضافة، ويمكن استبداله بـ Redis/Postgres NOTIFY لاحقاً دون تغيير الواجهة |
| الطباعة | CSS `@media print` بعرض **80mm** + RTL | طباعة حرارية دقيقة دون مكتبات ثقيلة |
| الاختبار | Vitest (منطق) + Playwright (دورة الطلب) | حماية قواعد العمل المالية |

**المال:** يُخزَّن كعدد صحيح بالأغورة (`Int` minor units) — لا أعداد عشرية ولا `Float` إطلاقاً. العملة المعتمدة هي الشيكل (ILS).

---

## 3. قاعدة البيانات

### المبادئ
- فصل: `Order` (طلب الزبون الأصلي، غير قابل للتعديل) ← `Invoice` (المستند المالي) ← `Payment`.
- كل صنف في الطلب/الفاتورة يحمل **لقطة سعر واسم** وقت البيع (تاريخ أسعار محفوظ).
- `branchId` موجود من اليوم على كل كيان تشغيلي (فرع واحد افتراضي).
- مفاتيح `cuid/uuid`، طوابع زمنية، قيود فريدة ومراجع خارجية.
- حالات كـ `String` + ثوابت TypeScript (متوافقة مع SQLite وPostgres معاً).

### الجداول

**الهوية والتنظيم**
- `Branch(id, name, code, address, phone, currency, isActive)`
- `User(id, email, passwordHash, name, isActive, branchId, createdAt)`
- `Role(id, key, name)` — `ADMIN`, `CASHIER` (قابل للإضافة)
- `Permission(id, key, name)`
- `RolePermission(roleId, permissionId)`
- `UserRole(userId, roleId)`
- `Employee(id, userId?, fullName, phone, jobTitle, branchId, isActive)` — منفصل عن حساب الدخول
- `Customer(id, name?, phone?, notes?)` — منفصل عن الطلب (اختياري في MVP)

**قائمة الطعام**
- `Category(id, branchId, name, description, imageUrl, sortOrder, isActive)`
- `MenuItem(id, categoryId, branchId, name, description, imageUrl, basePriceMinor, isAvailable, sortOrder, isActive)`
- `MenuItemPrice(id, menuItemId, priceMinor, effectiveFrom, reason)` — سجل الأسعار
- `OptionGroup(id, menuItemId, name, minSelect, maxSelect, isRequired, sortOrder)`
- `MenuItemOption(id, groupId, name, priceDeltaMinor, isAvailable, sortOrder)`

**الصالة**
- `DiningTable(id, branchId, number, label, isActive)` — رقم الطاولة فريد داخل الفرع

**الطلب (أصلي، ثابت)**
- `Order(id, orderNumber, branchId, tableId, customerId?, status, note, idempotencyKey UNIQUE, createdAt, confirmedAt, deliveredAt)`
- `OrderItem(id, orderId, menuItemId, nameSnapshot, unitPriceMinor, quantity, note, lineTotalMinor)`
- `OrderItemOption(id, orderItemId, optionId, nameSnapshot, priceDeltaMinor)`

**الفاتورة (المستند المالي القابل للتعديل قبل الاعتماد)**
- `Invoice(id, orderId UNIQUE, branchId, invoiceNumber, status, subtotalMinor, discountMinor, totalMinor, note, version, issuedAt, confirmedByUserId, lockedAt)`
- `InvoiceItem(id, invoiceId, menuItemId?, nameSnapshot, unitPriceMinor, quantity, note, lineTotalMinor, source)` — `source = CUSTOMER | CASHIER_ADDED`
- `InvoiceItemOption(...)`
- `InvoiceEdit(id, invoiceId, actorUserId, action, payloadJson, createdAt)` — سجل التعديلات المهمة

**الدفع (هيكل مستقبلي)**
- `Payment(id, invoiceId, method, amountMinor, status, reference, createdAt)`

**التشغيل**
- `OrderSequence(branchId, dateKey, lastNumber)` — أرقام طلبات متسلسلة يومياً
- `AuditLog(id, actorUserId?, entityType, entityId, action, beforeJson, afterJson, createdAt)`
- `AppSetting(key, valueJson, branchId?)`

### العلاقات المختصرة
```
Branch 1─* Category 1─* MenuItem 1─* OptionGroup 1─* MenuItemOption
Branch 1─* DiningTable
Order 1─1 Invoice 1─* InvoiceItem 1─* InvoiceItemOption
Order 1─* OrderItem 1─* OrderItemOption
Invoice 1─* Payment
User *─* Role *─* Permission
```

### قيود السلامة
- `Order.idempotencyKey` فريد → يمنع تكرار الطلب عند إعادة الإرسال.
- `Invoice.orderId` فريد → فاتورة واحدة لكل طلب.
- تغيير الحالة عبر **تحديث شرطي** (`WHERE status = 'PENDING_CONFIRMATION'`) داخل معاملة → يمنع التأكيد المزدوج.
- `lockedAt != null` يمنع أي تعديل على الفاتورة في طبقة الخدمة (وليس الواجهة فقط).

---

## 4. إدارة المستخدمين والصلاحيات

- RBAC مبني على `Role` + `Permission` + جدول ربط (وليس عمود نصي).
- الأدوار الأولية: `ADMIN` (إدارة القائمة والمستخدمين)، `CASHIER` (استقبال، تعديل، تأكيد، طباعة، تسليم).
- الصلاحيات بصيغة `order:read`, `order:confirm`, `order:deliver`, `invoice:edit`, `invoice:print`, `catalog:manage`, `user:manage`.
- التحقق **على الخادم في كل عملية** عبر `requirePermission()`، وليس في الواجهة.
- إضافة أدوار مستقبلية (نادل، مطبخ، محاسب…) = صفوف جديدة فقط.
- كلمات المرور bcrypt، جلسات HttpOnly، حماية CSRF مفعّلة افتراضياً في Server Actions.

---

## 5. اللحظية

```
Cashier / Customer (EventSource)
        ▲
        │ text/event-stream
   /api/realtime/stream?channel=...
        ▲
   EventBus (in-process)  ◄── services publish
        │
   (لاحقاً: Redis / Postgres LISTEN-NOTIFY دون تغيير الواجهة)
```

- أحداث: `order.created`, `order.confirmed`, `order.delivered`, `invoice.updated`.
- واجهة الزبون تشترك في قناة الطلب عبر `publicToken` عشوائي (لا كشف لبيانات الآخرين).
- لوحة الكاشير تشترك في قناة الفرع (محمية بالجلسة).
- عند الانقطاع: إعادة اتصال تلقائية + جلب الحالة الحالية (Reconciliation) عند كل اتصال، مع Polling احتياطي كل 15 ثانية.
- إشعار صوتي/بصري لطلب جديد في لوحة الكاشير.

---

## 6. دورة حياة الطلب والفاتورة

```
[الزبون يرسل]
     │  (transaction: Order + OrderItems + Invoice DRAFT + رقم متسلسل + Audit)
     ▼
PENDING_CONFIRMATION ──(الكاشير يعدّل الفاتورة DRAFT)──┐
     │                                                  │
     │ (confirm: قفل + احتساب نهائي + شرط الحالة)        │
     ▼                                                  ▼
  CONFIRMED  ──(طباعة / إعادة طباعة)──►  80mm Receipt
     │
     │ (deliver: شرط الحالة = CONFIRMED)
     ▼
  DELIVERED
```

**قواعد مطبقة في الخدمة:**
1. الأسعار تُقرأ من قاعدة البيانات وتُحسب على الخادم؛ أي سعر من العميل يُتجاهل.
2. `PENDING → CONFIRMED` مرة واحدة فقط (تحديث شرطي داخل معاملة).
3. `DELIVERED` مستحيل قبل `CONFIRMED`.
4. بعد `lockedAt` لا تعديل ولا حذف لأي بند.
5. كل تعديل كاشير يُسجَّل في `InvoiceEdit` + `AuditLog` مع الفاعل والوقت.
6. الطلب الأصلي (`OrderItem`) يبقى كما أرسله الزبون، والفاتورة تحمل `source` لكل بند للتمييز البصري بين «طلب الزبون» و«إضافة الكاشير».
7. إعادة الطباعة مجرد عرض للمعتمد — لا تنشئ طلباً ولا تغيّر بيانات.

---

## 7. قابلية التوسع

| وحدة مستقبلية | كيف تُضاف دون إعادة بناء |
|---|---|
| POS ومدفوعات | `Payment` و`PaymentAllocation` جاهزان؛ إضافة `CashSession` |
| ولاء وCRM | `Customer` قائم؛ جداول `LoyaltyAccount/Transaction` تُضاف وترتبط بالفاتورة |
| مخزون ومشتريات | جداول مستقلة تشير إلى `MenuItem`/`Branch` |
| موظفون ومناوبات | `Employee` منفصل عن `User`؛ إضافة `Shift/Attendance` |
| فروع متعددة | `branchId` موجود في كل الكيانات التشغيلية |
| تقارير | قراءة من `Invoice`/`InvoiceItem` المعتمدة فقط (مصدر حقيقة مالي) |
| أنواع طلبات (توصيل/سفري) | إضافة `OrderType` و`deliveryInfo` دون مساس بالفاتورة |
| مطبخ | حالة إضافية + قناة SSE جديدة |

---

## 8. الهوية البصرية (Impeccable / frontend-design)

**الاتجاه:** مطعم شاورما شامي — فحم، سماق، ثوم، بقدونس. ليست لوحة SaaS وردية ولا كريمي/تيراكوتا الافتراضية.

**الألوان**
| الرمز | القيمة | الاستخدام |
|---|---|---|
| فحم | `#171310` | الخلفية الداكنة، النصوص |
| دخان | `#2A221C` | الأسطح المرتفعة |
| سماق | `#9E2B2B` | العنصر المميز، الحالات الحرجة |
| زعفران | `#E9A93A` | الأسعار، التمييز، أزرار الإجراء |
| ثوم | `#F7F1E4` | الخلفية الفاتحة |
| بقدونس | `#3F6B4F` | النجاح، متاح، تم التسليم |

**الخطوط**
- العناوين: **Lalezar** — عربية عريضة ذات شخصية سوقية، تُستخدم بحدود.
- الواجهة: **IBM Plex Sans Arabic** — وضوح عالٍ للأرقام والجداول.
- الأرقام المالية: أرقام جدولية `tabular-nums`.

**الواجهات**
- الزبون: Mobile-first، شريط أقسام لاصق، بطاقات أفقية بصور كبيرة، سلة كـ Bottom Sheet، رقم طاولة كبير، متابعة حالة كخط زمني بثلاث نقاط.
- الكاشير: سطح مكتب، عمود طلبات (تذاكر) يمين + محرر فاتورة يسار، معاينة إيصال 80mm حيّة، أزرار كبيرة، تمييز واضح بين بنود الزبون وبنود الكاشير.
- الحركة: انتقالات قصيرة عند تغيّر الحالة فقط، واحترام `prefers-reduced-motion`.

---

## 9. خطة التنفيذ والاختبار

1. الأساس: المشروع، التصميم، Prisma، البذور (فرع، مستخدمون، قائمة طعام كاملة).
2. المصادقة + RBAC + حماية `/cashier`.
3. واجهة الزبون: القائمة، الخيارات، السلة، رقم الطاولة، الإرسال الآمن (Idempotency).
4. اللحظية: SSE + متابعة حالة الطلب.
5. لوحة الكاشير: الطابور، محرر الفاتورة، الاحتساب، الحفظ، التأكيد.
6. الطباعة 80mm وإعادة الطباعة.
7. التسليم + سجل التدقيق.
8. إدارة القائمة (أساسية).
9. اختبار دورة كاملة: إرسال → استقبال → تعديل → تأكيد → طباعة → تسليم، مع اختبار منع التكرار ومنع التأكيد المزدوج.
