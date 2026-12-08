import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { BRANCH_INFO, SITE_CATEGORIES } from "./site-menu.mjs";
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_PAYMENT_METHODS } from "./finance-seed.mjs";

const db = new PrismaClient();

// صورة واحدة موحّدة لكل الأصناف — يمكن تغييرها لاحقاً من إدارة القائمة.
const SHARED_IMAGE = "/images/plate.svg";

const PERMISSIONS = [
  ["order:read", "عرض الطلبات", "orders"],
  ["order:confirm", "تأكيد الطلبات", "orders"],
  ["order:deliver", "تسليم الطلبات", "orders"],
  ["invoice:edit", "تعديل الفواتير", "invoices"],
  ["invoice:print", "طباعة الفواتير", "invoices"],
  ["catalog:manage", "إدارة قائمة الطعام", "catalog"],
  ["user:manage", "إدارة المستخدمين", "users"],
  ["report:view", "عرض التقارير", "reports"],
  ["finance:view", "عرض الإدارة المالية", "finance"],
  ["finance:cash", "إدارة الصندوق والورديات", "finance"],
  ["finance:expense", "تسجيل المصروفات", "finance"],
  ["finance:expense:approve", "اعتماد ورفض المصروفات", "finance"],
  ["finance:manage", "إدارة إعدادات الإدارة المالية", "finance"],
  ["finance:close", "إغلاق اليوم المالي", "finance"],
  ["finance:refund", "استرجاع المبالغ للزبائن", "finance"],
  ["finance:adjust", "التسويات وتعديل يوم مالي مغلق", "finance"]
];

async function main() {
  console.log("→ تهيئة قاعدة البيانات…");

  const branch = await db.branch.upsert({
    where: { code: "ALABDALEH" },
    // لا نعيد كتابة بيانات الفرع إن كانت موجودة، حتى لا تُفقد تعديلات الإدارة.
    update: {},
    create: {
      code: "ALABDALEH",
      name: BRANCH_INFO.name,
      address: BRANCH_INFO.address,
      phone: BRANCH_INFO.phone,
      currency: BRANCH_INFO.currency
    }
  });

  for (const [key, name, group] of PERMISSIONS) {
    await db.permission.upsert({
      where: { key },
      update: { name, group },
      create: { key, name, group }
    });
  }
  const allPermissions = await db.permission.findMany();

  const adminRole = await db.role.upsert({
    where: { key: "ADMIN" },
    update: { name: "مدير النظام" },
    create: {
      key: "ADMIN",
      name: "مدير النظام",
      description: "صلاحية كاملة على النظام",
      isSystem: true
    }
  });
  const cashierRole = await db.role.upsert({
    where: { key: "CASHIER" },
    update: { name: "كاشير" },
    create: {
      key: "CASHIER",
      name: "الكاشير",
      description: "استقبال الطلبات وتعديلها وتأكيدها وإدارة القائمة",
      isSystem: true
    }
  });

  for (const permission of allPermissions) {
    await db.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: adminRole.id, permissionId: permission.id }
      },
      update: {},
      create: { roleId: adminRole.id, permissionId: permission.id }
    });
  }

  const cashierKeys = [
    "order:read",
    "order:confirm",
    "order:deliver",
    "invoice:edit",
    "invoice:print",
    "catalog:manage",
    "finance:view",
    "finance:cash",
    "finance:expense"
  ];
  for (const permission of allPermissions.filter((p) => cashierKeys.includes(p.key))) {
    await db.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: cashierRole.id, permissionId: permission.id }
      },
      update: {},
      create: { roleId: cashierRole.id, permissionId: permission.id }
    });
  }

  const accounts = [
    {
      email: "admin@alabdaleh.sa",
      password: "Admin@1234",
      name: "أبو العبد",
      roleId: adminRole.id,
      jobTitle: "مدير النظام"
    },
    {
      email: "cashier@alabdaleh.sa",
      password: "Cashier@1234",
      name: "محمد الكاشير",
      roleId: cashierRole.id,
      jobTitle: "كاشير"
    }
  ];

  for (const account of accounts) {
    const existing = await db.user.findUnique({ where: { email: account.email } });
    const user = existing
      ? await db.user.update({
          where: { email: account.email },
          data: { name: account.name, branchId: branch.id, isActive: true }
        })
      : await db.user.create({
          data: {
            email: account.email,
            passwordHash: await bcrypt.hash(account.password, 10),
            name: account.name,
            branchId: branch.id
          }
        });
    await db.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: account.roleId } },
      update: {},
      create: { userId: user.id, roleId: account.roleId }
    });
    const employee = await db.employee.findUnique({ where: { userId: user.id } });
    if (!employee) {
      await db.employee.create({
        data: {
          userId: user.id,
          fullName: account.name,
          jobTitle: account.jobTitle,
          branchId: branch.id
        }
      });
    }
  }

  const cashierUser = await db.user.findUnique({ where: { email: "cashier@alabdaleh.sa" } });

  for (let n = 1; n <= 25; n += 1) {
    await db.diningTable.upsert({
      where: { branchId_number: { branchId: branch.id, number: n } },
      update: { isActive: true },
      create: {
        branchId: branch.id,
        number: n,
        label: n <= 12 ? "صالة" : n <= 20 ? "طاولة عائلية" : "طاولة مميزة"
      }
    });
  }

  // ── الإدارة المالية: وسائل الدفع وتصنيفات المصروفات والإعدادات ──
  for (const method of DEFAULT_PAYMENT_METHODS) {
    await db.paymentMethod.upsert({
      where: { branchId_key: { branchId: branch.id, key: method.key } },
      // لا نعيد كتابة الأسماء إن عدّلها المدير لاحقاً.
      update: {},
      create: {
        branchId: branch.id,
        key: method.key,
        name: method.name,
        kind: method.kind,
        isCash: method.isCash,
        sortOrder: method.sortOrder
      }
    });
  }

  for (const category of DEFAULT_EXPENSE_CATEGORIES) {
    await db.expenseCategory.upsert({
      where: { branchId_key: { branchId: branch.id, key: category.key } },
      update: {},
      create: {
        branchId: branch.id,
        key: category.key,
        name: category.name,
        group: category.group,
        sortOrder: category.sortOrder
      }
    });
  }

  for (const [key, valueJson] of [
    ["finance.businessDayStartHour", "4"],
    ["finance.expenseAutoApprove", "true"],
    ["finance.timeZone", "Asia/Gaza"]
  ]) {
    const existingSetting = await db.appSetting.findFirst({
      where: { key, branchId: branch.id }
    });
    if (!existingSetting) {
      await db.appSetting.create({
        data: { key, branchId: branch.id, valueJson }
      });
    }
  }

  const existingItems = await db.menuItem.count({ where: { branchId: branch.id } });
  if (existingItems > 0) {
    console.log("→ القائمة موجودة مسبقاً، تم تحديث الحسابات والطاولات فقط.");
    return;
  }

  console.log(`→ إنشاء قائمة الطعام من abadla.site (${SITE_CATEGORIES.length} أقسام)…`);

  for (const category of SITE_CATEGORIES) {
    await db.category.create({
      data: {
        branchId: branch.id,
        name: category.name,
        description: category.description,
        imageUrl: SHARED_IMAGE,
        sortOrder: category.sortOrder,
        menuItems: {
          create: category.items.map((item, index) => ({
            branchId: branch.id,
            name: item.name,
            description: item.description,
            imageUrl: SHARED_IMAGE,
            basePriceMinor: item.priceMinor,
            sortOrder: index
          }))
        }
      }
    });
  }

  const items = await db.menuItem.findMany({ where: { branchId: branch.id } });
  for (const item of items) {
    await db.menuItemPrice.create({
      data: {
        menuItemId: item.id,
        priceMinor: item.basePriceMinor,
        reason: "السعر من موقع abadla.site"
      }
    });
  }

  // طلبات تجريبية لتظهر لوحة الكاشير حيّة عند أول تشغيل
  const tables = await db.diningTable.findMany({ where: { branchId: branch.id } });
  const sampleOrders = [
    {
      table: 3,
      note: "بدون صوص، وثومية زيادة",
      items: [
        { name: "فرشوحة دبل عادي", qty: 2, note: null },
        { name: "صحن شيبس كبير", qty: 1, note: null },
        { name: "عصير ليمون ونعنع", qty: 2, note: null }
      ]
    },
    {
      table: 7,
      note: null,
      items: [
        { name: "بيتزا مكسيكي وسط", qty: 1, note: null },
        { name: "سلطة تركية", qty: 1, note: null },
        { name: "موهيتو فراولة", qty: 2, note: null }
      ]
    },
    {
      table: 11,
      note: "طلب عائلي",
      items: [
        { name: "صفيحة ذهبية", qty: 1, note: null },
        { name: "كريب دبي", qty: 1, note: null },
        { name: "فرشوحة دبل لحمة", qty: 2, note: null },
        { name: "شاي", qty: 3, note: null }
      ]
    }
  ];

  const allItems = await db.menuItem.findMany({ where: { branchId: branch.id } });
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
  let seq = 0;

  for (const sample of sampleOrders) {
    seq += 1;
    const table = tables.find((t) => t.number === sample.table) ?? tables[0];
    const lines = sample.items
      .map((line) => {
        const menuItem = allItems.find((i) => i.name === line.name);
        if (!menuItem) return null;
        return {
          menuItem,
          qty: line.qty,
          note: line.note,
          total: menuItem.basePriceMinor * line.qty
        };
      })
      .filter(Boolean);

    const total = lines.reduce((sum, line) => sum + line.total, 0);

    const order = await db.order.create({
      data: {
        orderNumber: seq,
        dateKey,
        branchId: branch.id,
        tableId: table.id,
        status: seq === 3 ? "CONFIRMED" : "PENDING_CONFIRMATION",
        note: sample.note,
        publicToken: `demo-${seq}-${Math.random().toString(36).slice(2, 10)}`,
        idempotencyKey: `seed-order-${seq}`,
        confirmedAt: seq === 3 ? new Date(Date.now() - 8 * 60 * 1000) : null,
        items: {
          create: lines.map((line) => ({
            menuItemId: line.menuItem.id,
            nameSnapshot: line.menuItem.name,
            unitPriceMinor: line.menuItem.basePriceMinor,
            quantity: line.qty,
            note: line.note,
            lineTotalMinor: line.total
          }))
        }
      }
    });

    await db.invoice.create({
      data: {
        orderId: order.id,
        branchId: branch.id,
        invoiceNumber: seq,
        dateKey,
        status: seq === 3 ? "ISSUED" : "DRAFT",
        subtotalMinor: total,
        totalMinor: total,
        note: sample.note,
        issuedAt: seq === 3 ? new Date(Date.now() - 8 * 60 * 1000) : null,
        // الفاتورة تبقى مفتوحة بعد التأكيد ولا تُقفل إلا عند «تم الدفع».
        lockedAt: null,
        confirmedByUserId: seq === 3 ? cashierUser?.id ?? null : null,
        items: {
          create: lines.map((line, index) => ({
            menuItemId: line.menuItem.id,
            nameSnapshot: line.menuItem.name,
            unitPriceMinor: line.menuItem.basePriceMinor,
            quantity: line.qty,
            note: line.note,
            lineTotalMinor: line.total,
            source: "CUSTOMER",
            sortOrder: index
          }))
        }
      }
    });
  }

  // طلب توصيل تجريبي مدفوع مسبقاً عبر جوّال باي
  const first =
    allItems.find((item) => item.name === "فرشوحة دبل عادي") ?? allItems[0];
  const second =
    allItems.find((item) => item.name === "صحن شيبس كبير") ?? allItems[1];
  if (first && second) {
    seq += 1;
    const deliveryLines = [
      { menuItem: first, qty: 2, note: "ثوم إضافي", total: first.basePriceMinor * 2 },
      { menuItem: second, qty: 1, note: null, total: second.basePriceMinor }
    ];
    const deliveryTotal = deliveryLines.reduce((sum, l) => sum + l.total, 0);
    const now = new Date();
    const deliveryOrder = await db.order.create({
      data: {
        orderNumber: seq,
        dateKey,
        branchId: branch.id,
        tableId: null,
        channel: "DELIVERY",
        paymentStatus: "PAID",
        deliveryName: "خالد العبادلة",
        deliveryPhone: "0599123456",
        deliveryAddress: "خانيونس — القرارة — شارع البحر",
        deliveryStatus: "PENDING",
        status: "PENDING_CONFIRMATION",
        note: "الاتصال عند الوصول",
        paidAt: now,
        publicToken: `seed-delivery-${seq}-${Math.random().toString(36).slice(2, 10)}`,
        idempotencyKey: `seed-delivery-${dateKey}-${seq}`,
        items: {
          create: deliveryLines.map((line) => ({
            menuItemId: line.menuItem.id,
            nameSnapshot: line.menuItem.name,
            unitPriceMinor: line.menuItem.basePriceMinor,
            quantity: line.qty,
            note: line.note,
            lineTotalMinor: line.total
          }))
        }
      }
    });
    const deliveryInvoice = await db.invoice.create({
      data: {
        orderId: deliveryOrder.id,
        branchId: branch.id,
        invoiceNumber: seq,
        dateKey,
        status: "ISSUED",
        subtotalMinor: deliveryTotal,
        totalMinor: deliveryTotal,
        note: "طلب توصيل مدفوع مسبقاً",
        issuedAt: now,
        lockedAt: now,
        paidAt: now,
        items: {
          create: deliveryLines.map((line, index) => ({
            menuItemId: line.menuItem.id,
            nameSnapshot: line.menuItem.name,
            unitPriceMinor: line.menuItem.basePriceMinor,
            quantity: line.qty,
            note: line.note,
            lineTotalMinor: line.total,
            source: "CUSTOMER",
            sortOrder: index
          }))
        }
      }
    });
    await db.payment.create({
      data: {
        invoiceId: deliveryInvoice.id,
        method: "JAWWAL_PAY",
        provider: "JAWWAL_PAY",
        subtotalMinor: deliveryTotal,
        discountMinor: 0,
        amountMinor: deliveryTotal,
        status: "COMPLETED",
        reference: `SEED-JP-${seq}`,
        externalRef: `SEED-JP-${seq}`
      }
    });
  }

  await db.orderSequence.upsert({
    where: { branchId_dateKey: { branchId: branch.id, dateKey } },
    update: { lastNumber: seq },
    create: { branchId: branch.id, dateKey, lastNumber: seq }
  });

  console.log("✓ تم إنشاء البيانات التجريبية بنجاح");
  console.log(`  ${SITE_CATEGORIES.reduce((sum, c) => sum + c.items.length, 0)} صنف في ${SITE_CATEGORIES.length} أقسام`);
  console.log("  مدير:  admin@alabdaleh.sa / Admin@1234");
  console.log("  كاشير: cashier@alabdaleh.sa / Cashier@1234");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
