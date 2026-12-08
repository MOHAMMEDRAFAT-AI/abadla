import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http";
import { CUSTOMER_ADDITION_STATUSES, DELIVERY_STATUS, ORDER_CHANNEL, ORDER_STATUS, PAYMENT_STATUS } from "@/lib/constants";
import { validateTablePin } from "@/lib/table-pin";
import { isDiscountValid } from "@/lib/tables";
import { initiateJawwalPayment } from "@/modules/payments/service";
import type { SessionUser } from "@/lib/auth";
import type { PublicOrderView } from "./types";

export type { PublicOrderView } from "./types";

export type CreateOrderItemInput = {
  menuItemId: string;
  quantity: number;
  optionIds: string[];
  note?: string;
};

export type CreateOrderInput = {
  channel?: "DINE_IN" | "DELIVERY";
  tableId?: string;
  tablePin?: string;
  deliveryName?: string;
  deliveryPhone?: string;
  deliveryAddress?: string;
  note?: string;
  items: CreateOrderItemInput[];
  origin?: string;
};

/** إنشاء طلب من نقطة بيع الكاشير — بدون رمز طاولة الجمهور. */
export type CreateCashierOrderInput = {
  channel?: "DINE_IN" | "DELIVERY";
  tableId?: string;
  deliveryName?: string;
  deliveryPhone?: string;
  deliveryAddress?: string;
  note?: string;
  items: CreateOrderItemInput[];
  discountMinor?: number;
  /** اعتماد الفاتورة مباشرة بدل ترك الطلب بانتظار التأكيد */
  confirm?: boolean;
  idempotencyKey?: string;
};

export type CreatedCashierOrder = {
  id: string;
  orderNumber: number;
  status: string;
  channel: string;
  totalMinor: number;
  discountMinor: number;
  subtotalMinor: number;
  publicToken: string;
  createdAt: string;
};

type PricedOption = {
  optionId: string;
  groupName: string;
  name: string;
  priceDeltaMinor: number;
};

type PricedLine = {
  menuItemId: string;
  name: string;
  unitPriceMinor: number;
  quantity: number;
  note: string | null;
  lineTotalMinor: number;
  options: PricedOption[];
};

/** يتحقق من الخيارات ويحسب سعر الوحدة من قاعدة البيانات — لا يثق بأي سعر من العميل */
export async function priceLines(
  branchId: string,
  items: CreateOrderItemInput[],
  options?: {
    /** بصمات البنود الأصلية المسموح بها حتى لو أصبحت غير متاحة */
    allowedUnavailableKeys?: Set<string>;
    /** أقصى كمية مسموحة لكل بصمة أصلية — يمنع زيادة كمية صنف غير متاح */
    maxQuantityByKey?: Map<string, number>;
  }
): Promise<PricedLine[]> {
  if (!items.length) throw new AppError("السلة فارغة", 422, "EMPTY_CART");
  if (items.length > 60) throw new AppError("عدد الأصناف كبير جداً", 422);

  const ids = [...new Set(items.map((i) => i.menuItemId))];
  const menuItems = await db.menuItem.findMany({
    where: { id: { in: ids }, branchId, isActive: true },
    include: {
      optionGroups: {
        include: { options: true }
      }
    }
  });
  const byId = new Map(menuItems.map((m) => [m.id, m]));
  const usedBySignature = new Map<string, number>();

  return items.map((line) => {
    const item = byId.get(line.menuItemId);
    if (!item) throw new AppError("أحد الأصناف غير متوفر في القائمة", 422, "ITEM_NOT_FOUND");

    const quantity = Math.floor(line.quantity);
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 50) {
      throw new AppError("الكمية غير صالحة", 422, "BAD_QTY");
    }

    const selected = new Set(line.optionIds ?? []);
    const signature = `${item.id}|${[...selected].sort().join(",")}`;
    // البنود الأصلية تُقبل حتى لو أصبح الصنف أو الخيار غير متاح لاحقاً
    const allowUnavailable = options?.allowedUnavailableKeys?.has(signature) ?? false;

    if (!item.isAvailable && !allowUnavailable) {
      throw new AppError(`«${item.name}» غير متاح حالياً`, 422, "ITEM_UNAVAILABLE");
    }

    const chosenOptions: PricedOption[] = [];
    let lineUnavailable = !item.isAvailable;

    for (const group of item.optionGroups) {
      const chosen = group.options.filter((o) => selected.has(o.id));
      if (chosen.length < group.minSelect) {
        throw new AppError(`اختر ${group.name} لصنف «${item.name}»`, 422, "OPTION_REQUIRED");
      }
      if (chosen.length > group.maxSelect) {
        throw new AppError(`الحد الأقصى لـ${group.name} هو ${group.maxSelect}`, 422, "OPTION_LIMIT");
      }
      for (const option of chosen) {
        if (!option.isAvailable) lineUnavailable = true;
        if (!option.isAvailable && !allowUnavailable) {
          throw new AppError(`الخيار «${option.name}» غير متاح`, 422, "OPTION_UNAVAILABLE");
        }
        chosenOptions.push({
          optionId: option.id,
          groupName: group.name,
          name: option.name,
          priceDeltaMinor: option.priceDeltaMinor
        });
      }
    }

    // صنف/خيار أصبح غير متاح: نسمح بتعديل الطلب الأصلي بالإنقاص فقط، لا بزيادة الكمية
    const usedTotal = (usedBySignature.get(signature) ?? 0) + quantity;
    usedBySignature.set(signature, usedTotal);
    if (lineUnavailable) {
      const cap = options?.maxQuantityByKey?.get(signature);
      if (cap !== undefined && usedTotal > cap) {
        throw new AppError(
          `«${item.name}» غير متاح حالياً — لا يمكن زيادة الكمية`,
          422,
          "ITEM_UNAVAILABLE_QTY"
        );
      }
    }

    const unknown = [...selected].filter(
      (id) => !item.optionGroups.some((g) => g.options.some((o) => o.id === id))
    );
    if (unknown.length) throw new AppError("خيار غير صالح", 422, "BAD_OPTION");

    const unitPriceMinor =
      item.basePriceMinor + chosenOptions.reduce((sum, o) => sum + o.priceDeltaMinor, 0);

    return {
      menuItemId: item.id,
      name: item.name,
      unitPriceMinor,
      quantity,
      note: line.note?.trim().slice(0, 200) || null,
      lineTotalMinor: unitPriceMinor * quantity,
      options: chosenOptions
    };
  });
}

function riyadhDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

/**
 * قفل استشاري على مستوى المعاملة لكل طاولة.
 * يمنع نافذتين من فتح طلبين متزامنين لنفس الطاولة قبل أن يصل قيد الفهرس الفريد.
 * PostgreSQL فقط (بيئة الإنتاج) — نتجاوز القفل في قواعد البيانات المحلية القديمة.
 */
async function lockTableForOrder(tx: Prisma.TransactionClient, tableId: string) {
  if (!process.env.DATABASE_URL?.startsWith("postgres")) return;
  // pg_advisory_xact_lock يعيد نوع void، وPrisma لا يستطيع فكّ تسلسل هذا النوع.
  // نغلّفه باستعلام فرعي يعيد عدداً صحيحاً حتى تعمل القراءة بأمان.
  await tx.$queryRawUnsafe(
    "SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1)::bigint)) AS _lock",
    `order-table:${tableId}`
  );
}

function uniqueTarget(error: unknown): string {
  if (
    typeof error === "object" &&
    error &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: string[] | string } }).meta?.target;
    return Array.isArray(target) ? target.join(",") : String(target ?? "");
  }
  return "";
}

function tableOccupiedError() {
  return new AppError(
    "هذه الطاولة مشغولة حالياً بطلب مفتوح — افتح الطلب القائم بدل إنشاء طلب جديد",
    409,
    "TABLE_OCCUPIED"
  );
}

function validateDiscount(subtotalMinor: number, discountMinor: number) {
  if (!isDiscountValid(subtotalMinor, discountMinor)) {
    throw new AppError("قيمة الخصم غير صالحة أو تتجاوز المجموع الفرعي", 422, "BAD_DISCOUNT");
  }
}

export type CreatedOrder = {
  id: string;
  orderNumber: number;
  publicToken: string;
  totalMinor: number;
  createdAt: string;
  channel: string;
  checkoutUrl?: string | null;
  /** رمز المتابعة لطلبات التوصيل فقط (4 أرقام، يُعرض للعميل مرة واحدة عند الإنشاء) */
  deliveryPin?: string | null;
};

export async function createOrder(
  branchId: string,
  input: CreateOrderInput,
  idempotencyKey: string
): Promise<CreatedOrder> {
  if (!idempotencyKey || idempotencyKey.length < 8) {
    throw new AppError("مفتاح الطلب غير صالح", 422, "BAD_IDEMPOTENCY");
  }

  // إعادة المحاولة بنفس المفتاح تُعيد نفس الطلب ولا تنشئ نسخة جديدة
  const existing = await db.order.findUnique({
    where: { idempotencyKey },
    include: { invoice: true }
  });
  if (existing) {
    let checkoutUrl: string | null = null;
    if (existing.channel === ORDER_CHANNEL.DELIVERY && existing.paymentStatus !== PAYMENT_STATUS.PAID) {
      const payment = await initiateJawwalPayment({
        orderId: existing.id,
        orderNumber: existing.orderNumber,
        amountMinor: existing.invoice?.totalMinor ?? 0,
        customerName: existing.deliveryName ?? "زبون",
        customerPhone: existing.deliveryPhone ?? "",
        origin: input.origin ?? ""
      });
      checkoutUrl = payment.checkoutUrl;
    }
    return {
      id: existing.id,
      orderNumber: existing.orderNumber,
      publicToken: existing.publicToken,
      totalMinor: existing.invoice?.totalMinor ?? 0,
      createdAt: existing.createdAt.toISOString(),
      channel: existing.channel,
      checkoutUrl
    };
  }

  const channel = input.channel === ORDER_CHANNEL.DELIVERY ? ORDER_CHANNEL.DELIVERY : ORDER_CHANNEL.DINE_IN;
  let table: { id: string; number: number } | null = null;
  let tablePinHash: string | null = null;
  let deliveryPin: string | null = null;
  let deliveryPinHash: string | null = null;
  let deliveryName: string | null = null;
  let deliveryPhone: string | null = null;
  let deliveryAddress: string | null = null;

  if (channel === ORDER_CHANNEL.DINE_IN) {
    const found = input.tableId
      ? await db.diningTable.findFirst({
          where: { id: input.tableId, branchId, isActive: true }
        })
      : null;
    if (!found) throw new AppError("رقم الطاولة غير صالح", 422, "BAD_TABLE");

    const pinResult = validateTablePin(input.tablePin ?? "");
    if (!pinResult.ok) {
      throw new AppError(pinResult.error, 422, "WEAK_TABLE_PIN");
    }
    tablePinHash = await bcrypt.hash(pinResult.pin, 8);
    table = found;
  } else {
    deliveryName = input.deliveryName?.trim().slice(0, 120) ?? "";
    deliveryPhone = input.deliveryPhone?.trim().slice(0, 40) ?? "";
    deliveryAddress = input.deliveryAddress?.trim().slice(0, 300) ?? "";
    if (deliveryName.length < 2 || deliveryPhone.length < 6 || deliveryAddress.length < 5) {
      throw new AppError("بيانات التوصيل غير مكتملة", 422, "BAD_DELIVERY_INFO");
    }
    // رمز متابعة طلب التوصيل من 4 أرقام فقط، बिना رقم طاولة
    deliveryPin = randomInt(0, 10000).toString().padStart(4, "0");
    deliveryPinHash = await bcrypt.hash(deliveryPin, 8);
  }

  const lines = await priceLines(branchId, input.items);
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotalMinor, 0);
  const note = input.note?.trim().slice(0, 500) || null;
  const publicToken = randomBytes(18).toString("base64url");
  const dateKey = riyadhDateKey();

  try {
    const order = await db.$transaction(async (tx) => {
      if (channel === ORDER_CHANNEL.DINE_IN && table) {
        await lockTableForOrder(tx, table.id);
        const occupied = await tx.order.findFirst({
          where: {
            tableId: table.id,
            channel: ORDER_CHANNEL.DINE_IN,
            status: { not: ORDER_STATUS.PAID }
          },
          select: { id: true }
        });
        if (occupied) {
          throw new AppError(
            "هذه الطاولة مشغولة حالياً بطلب قائم — يمكنك متابعة الطلب برقم الطاولة والرمز",
            409,
            "TABLE_OCCUPIED"
          );
        }
      }

      const sequence = await tx.orderSequence.upsert({
        where: { branchId_dateKey: { branchId, dateKey } },
        create: { branchId, dateKey, lastNumber: 1 },
        update: { lastNumber: { increment: 1 } }
      });
      const orderNumber = sequence.lastNumber;

      const created = await tx.order.create({
        data: {
          orderNumber,
          dateKey,
          branchId,
          tableId: table?.id ?? null,
          tablePinHash,
          deliveryPinHash,
          channel,
          paymentStatus: PAYMENT_STATUS.UNPAID,
          deliveryName,
          deliveryPhone,
          deliveryAddress,
          deliveryStatus: channel === ORDER_CHANNEL.DELIVERY ? DELIVERY_STATUS.PENDING : null,
          status: ORDER_STATUS.PENDING,
          note,
          publicToken,
          idempotencyKey,
          items: {
            create: lines.map((line) => ({
              menuItemId: line.menuItemId,
              nameSnapshot: line.name,
              unitPriceMinor: line.unitPriceMinor,
              quantity: line.quantity,
              note: line.note,
              lineTotalMinor: line.lineTotalMinor,
              options: {
                create: line.options.map((o) => ({
                  optionId: o.optionId,
                  groupNameSnapshot: o.groupName,
                  nameSnapshot: o.name,
                  priceDeltaMinor: o.priceDeltaMinor
                }))
              }
            }))
          }
        }
      });

      await tx.invoice.create({
        data: {
          orderId: created.id,
          branchId,
          invoiceNumber: orderNumber,
          dateKey,
          status: "DRAFT",
          subtotalMinor: subtotal,
          totalMinor: subtotal,
          note,
          items: {
            create: lines.map((line, index) => ({
              menuItemId: line.menuItemId,
              nameSnapshot: line.name,
              unitPriceMinor: line.unitPriceMinor,
              quantity: line.quantity,
              note: line.note,
              lineTotalMinor: line.lineTotalMinor,
              source: "CUSTOMER",
              sortOrder: index,
              options: {
                create: line.options.map((o) => ({
                  optionId: o.optionId,
                  groupNameSnapshot: o.groupName,
                  nameSnapshot: o.name,
                  priceDeltaMinor: o.priceDeltaMinor
                }))
              }
            }))
          }
        }
      });

      await tx.auditLog.create({
        data: {
          entityType: "Order",
          entityId: created.id,
          action: "ORDER_CREATED",
          afterJson: JSON.stringify({ orderNumber, channel, table: table?.number ?? null, subtotal })
        }
      });

      return created;
    }, { maxWait: 5000, timeout: 20000 });

    let checkoutUrl: string | null = null;
    if (channel === ORDER_CHANNEL.DELIVERY) {
      const payment = await initiateJawwalPayment({
        orderId: order.id,
        orderNumber: order.orderNumber,
        amountMinor: subtotal,
        customerName: deliveryName ?? "زبون",
        customerPhone: deliveryPhone ?? "",
        origin: input.origin ?? ""
      });
      checkoutUrl = payment.checkoutUrl;
    }

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      publicToken: order.publicToken,
      totalMinor: subtotal,
      createdAt: order.createdAt.toISOString(),
      channel,
      checkoutUrl,
      deliveryPin: channel === ORDER_CHANNEL.DELIVERY ? deliveryPin : null
    };
  } catch (error: unknown) {
    const target = uniqueTarget(error);
    if (target.includes("tableId")) throw tableOccupiedError();
    // تسابق ضغطتين متتاليتين: نُعيد الطلب الموجود بدل إنشاء نسخة ثانية
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      const raced = await db.order.findUnique({
        where: { idempotencyKey },
        include: { invoice: true }
      });
      if (raced) {
        return {
          id: raced.id,
          orderNumber: raced.orderNumber,
          publicToken: raced.publicToken,
          totalMinor: raced.invoice?.totalMinor ?? 0,
          createdAt: raced.createdAt.toISOString(),
          channel: raced.channel
        };
      }
    }
    throw error;
  }
}

/**
 * إنشاء طلب من نقطة بيع الكاشير.
 * يعيد استخدام نفس Order/OrderItem/Invoice/InvoiceItem والأسعار المحسوبة على الخادم،
 * لكنه لا يطلب رمز طاولة الجمهور ولا يبدأ دفعاً إلكترونياً لطلبات التوصيل.
 */
export async function createCashierOrder(
  branchId: string,
  actor: SessionUser,
  input: CreateCashierOrderInput
): Promise<CreatedCashierOrder> {
  const key = input.idempotencyKey?.trim();
  if (key && (key.length < 8 || key.length > 120)) {
    throw new AppError("مفتاح الطلب غير صالح", 422, "BAD_IDEMPOTENCY");
  }
  const idempotencyKey = key || `pos-${randomBytes(16).toString("hex")}`;

  const existing = await db.order.findUnique({
    where: { idempotencyKey },
    include: { invoice: true }
  });
  if (existing) {
    if (existing.branchId !== branchId) {
      throw new AppError("مفتاح الطلب مستخدم في فرع آخر", 409, "BAD_IDEMPOTENCY");
    }
    return {
      id: existing.id,
      orderNumber: existing.orderNumber,
      status: existing.status,
      channel: existing.channel,
      totalMinor: existing.invoice?.totalMinor ?? 0,
      discountMinor: existing.invoice?.discountMinor ?? 0,
      subtotalMinor: existing.invoice?.subtotalMinor ?? 0,
      publicToken: existing.publicToken,
      createdAt: existing.createdAt.toISOString()
    };
  }

  const channel = input.channel === ORDER_CHANNEL.DELIVERY ? ORDER_CHANNEL.DELIVERY : ORDER_CHANNEL.DINE_IN;
  let table: { id: string; number: number } | null = null;
  let deliveryName: string | null = null;
  let deliveryPhone: string | null = null;
  let deliveryAddress: string | null = null;

  if (channel === ORDER_CHANNEL.DINE_IN) {
    const found = input.tableId
      ? await db.diningTable.findFirst({ where: { id: input.tableId, branchId, isActive: true } })
      : null;
    if (!found) throw new AppError("رقم الطاولة غير صالح", 422, "BAD_TABLE");
    table = found;
  } else {
    deliveryName = input.deliveryName?.trim().slice(0, 120) ?? "";
    deliveryPhone = input.deliveryPhone?.trim().slice(0, 40) ?? "";
    deliveryAddress = input.deliveryAddress?.trim().slice(0, 300) ?? "";
    if (deliveryName.length < 2 || deliveryPhone.length < 6 || deliveryAddress.length < 5) {
      throw new AppError("بيانات التوصيل غير مكتملة", 422, "BAD_DELIVERY_INFO");
    }
  }

  const lines = await priceLines(branchId, input.items);
  const subtotalMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  const discountMinor = input.discountMinor ?? 0;
  validateDiscount(subtotalMinor, discountMinor);
  const totalMinor = subtotalMinor - discountMinor;
  const note = input.note?.trim().slice(0, 500) || null;
  const publicToken = randomBytes(18).toString("base64url");
  const dateKey = riyadhDateKey();
  const confirm = input.confirm === true;
  const now = new Date();

  try {
    const order = await db.$transaction(
      async (tx) => {
        if (channel === ORDER_CHANNEL.DINE_IN && table) {
          await lockTableForOrder(tx, table.id);
          const occupied = await tx.order.findFirst({
            where: {
              tableId: table.id,
              channel: ORDER_CHANNEL.DINE_IN,
              status: { not: ORDER_STATUS.PAID }
            },
            select: { id: true }
          });
          if (occupied) throw tableOccupiedError();
        }

        const sequence = await tx.orderSequence.upsert({
          where: { branchId_dateKey: { branchId, dateKey } },
          create: { branchId, dateKey, lastNumber: 1 },
          update: { lastNumber: { increment: 1 } }
        });
        const orderNumber = sequence.lastNumber;

        const created = await tx.order.create({
          data: {
            orderNumber,
            dateKey,
            branchId,
            tableId: table?.id ?? null,
            // طلب الكاشير لا يحمل رمز طاولة الجمهور
            tablePinHash: null,
            createdByUserId: actor.id,
            channel,
            paymentStatus: PAYMENT_STATUS.UNPAID,
            deliveryName,
            deliveryPhone,
            deliveryAddress,
            deliveryStatus: channel === ORDER_CHANNEL.DELIVERY ? DELIVERY_STATUS.PENDING : null,
            status: confirm ? ORDER_STATUS.CONFIRMED : ORDER_STATUS.PENDING,
            confirmedAt: confirm ? now : null,
            note,
            publicToken,
            idempotencyKey,
            items: {
              create: lines.map((line) => ({
                menuItemId: line.menuItemId,
                nameSnapshot: line.name,
                unitPriceMinor: line.unitPriceMinor,
                quantity: line.quantity,
                note: line.note,
                lineTotalMinor: line.lineTotalMinor,
                options: {
                  create: line.options.map((option) => ({
                    optionId: option.optionId,
                    groupNameSnapshot: option.groupName,
                    nameSnapshot: option.name,
                    priceDeltaMinor: option.priceDeltaMinor
                  }))
                }
              }))
            }
          }
        });

        const invoice = await tx.invoice.create({
          data: {
            orderId: created.id,
            branchId,
            invoiceNumber: orderNumber,
            dateKey,
            status: confirm ? "ISSUED" : "DRAFT",
            subtotalMinor,
            discountMinor,
            totalMinor,
            note,
            issuedAt: confirm ? now : null,
            confirmedByUserId: confirm ? actor.id : null,
            items: {
              create: lines.map((line, index) => ({
                menuItemId: line.menuItemId,
                nameSnapshot: line.name,
                unitPriceMinor: line.unitPriceMinor,
                quantity: line.quantity,
                note: line.note,
                lineTotalMinor: line.lineTotalMinor,
                source: "CASHIER_ADDED",
                sortOrder: index,
                options: {
                  create: line.options.map((option) => ({
                    optionId: option.optionId,
                    groupNameSnapshot: option.groupName,
                    nameSnapshot: option.name,
                    priceDeltaMinor: option.priceDeltaMinor
                  }))
                }
              }))
            }
          }
        });

        await tx.auditLog.create({
          data: {
            actorUserId: actor.id,
            entityType: "Order",
            entityId: created.id,
            action: "ORDER_CREATED",
            afterJson: JSON.stringify({
              orderNumber,
              channel,
              table: table?.number ?? null,
              subtotalMinor,
              discountMinor,
              totalMinor,
              source: "CASHIER_POS",
              confirmed: confirm
            })
          }
        });

        if (confirm) {
          await tx.invoiceEdit.create({
            data: {
              invoiceId: invoice.id,
              actorUserId: actor.id,
              action: "CONFIRMED",
              payloadJson: JSON.stringify({
                totalMinor,
                discountMinor,
                confirmedBy: actor.name,
                source: "CASHIER_POS"
              })
            }
          });
        }

        return created;
      },
      { maxWait: 5000, timeout: 20000 }
    );

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      channel: order.channel,
      totalMinor,
      discountMinor,
      subtotalMinor,
      publicToken: order.publicToken,
      createdAt: order.createdAt.toISOString()
    };
  } catch (error: unknown) {
    if (uniqueTarget(error).includes("tableId")) throw tableOccupiedError();
    throw error;
  }
}

export type AddedOrderItems = {
  totalMinor: number;
  addedMinor: number;
  addedCount: number;
};

/**
 * إضافة أصناف إلى طلب قائم (بعد تأكيد الكاشير وقبل الدفع).
 * تُضاف البنود إلى الفاتورة الحالية ويُنبَّه الكاشير لتأكيد الإضافة.
 */
export async function addOrderItems(
  token: string,
  input: { items: CreateOrderItemInput[] }
): Promise<AddedOrderItems> {
  if (!token || token.length < 10) {
    throw new AppError("رابط الطلب غير صالح", 404, "NOT_FOUND");
  }

  const order = await db.order.findUnique({
    where: { publicToken: token },
    include: { invoice: true }
  });
  if (!order || !order.invoice) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");

  if (order.status === ORDER_STATUS.PAID || order.invoice.lockedAt) {
    throw new AppError("تم دفع هذه الفاتورة ولا يمكن إضافة أصناف", 409, "INVOICE_LOCKED");
  }
  if (!CUSTOMER_ADDITION_STATUSES.includes(order.status)) {
    throw new AppError(
      "يمكنك إضافة أصناف بعد أن يؤكد الكاشير طلبك",
      409,
      "NOT_CONFIRMED"
    );
  }

  const lines = await priceLines(order.branchId, input.items);
  if (lines.length === 0) throw new AppError("لم تُضف أي أصناف", 422, "EMPTY_ADDITION");

  const addedMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  const addedCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const now = new Date();

  const invoice = await db.$transaction(async (tx) => {
    // حارس ذرّي: لا نضيف إلى فاتورة قُفلت في هذه الأثناء
    const changed = await tx.invoice.updateMany({
      where: { id: order.invoice!.id, lockedAt: null },
      data: {
        subtotalMinor: { increment: addedMinor },
        totalMinor: { increment: addedMinor },
        version: { increment: 1 }
      }
    });
    if (changed.count !== 1) {
      throw new AppError("تم دفع هذه الفاتورة ولا يمكن إضافة أصناف", 409, "INVOICE_LOCKED");
    }

    const last = await tx.invoiceItem.aggregate({
      where: { invoiceId: order.invoice!.id },
      _max: { sortOrder: true }
    });
    let sortOrder = (last._max.sortOrder ?? -1) + 1;

    for (const line of lines) {
      await tx.invoiceItem.create({
        data: {
          invoiceId: order.invoice!.id,
          menuItemId: line.menuItemId,
          nameSnapshot: line.name,
          unitPriceMinor: line.unitPriceMinor,
          quantity: line.quantity,
          note: line.note,
          lineTotalMinor: line.lineTotalMinor,
          source: "CUSTOMER_ADDED",
          sortOrder: sortOrder++,
          options: {
            create: line.options.map((option) => ({
              optionId: option.optionId,
              groupNameSnapshot: option.groupName,
              nameSnapshot: option.name,
              priceDeltaMinor: option.priceDeltaMinor
            }))
          }
        }
      });
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        pendingAdditionCount: { increment: lines.length },
        pendingAdditionAt: now
      }
    });

    await tx.auditLog.create({
      data: {
        entityType: "Order",
        entityId: order.id,
        action: "CUSTOMER_ADDED_ITEMS",
        afterJson: JSON.stringify({
          addedMinor,
          items: lines.map((line) => ({
            name: line.name,
            quantity: line.quantity,
            unitPriceMinor: line.unitPriceMinor
          }))
        })
      }
    });

    return tx.invoice.findUniqueOrThrow({ where: { id: order.invoice!.id } });
  }, { maxWait: 5000, timeout: 20000 });

  return { totalMinor: invoice.totalMinor, addedMinor, addedCount };
}

export async function getPublicOrder(token: string): Promise<PublicOrderView | null> {
  if (!token || token.length < 10) return null;
  const order = await db.order.findUnique({
    where: { publicToken: token },
    include: {
      table: true,
      invoice: { include: { items: { include: { options: true }, orderBy: { sortOrder: "asc" } } } }
    }
  });
  if (!order) return null;

  const useInvoice = order.invoice?.status === "ISSUED";
  const originalItems = useInvoice
    ? []
    : await db.orderItem.findMany({
        where: { orderId: order.id },
        orderBy: { id: "asc" },
        include: { options: true }
      });
  const items = useInvoice
    ? order.invoice!.items.map((i) => ({
        id: i.id,
        name: i.nameSnapshot,
        quantity: i.quantity,
        unitPriceMinor: i.unitPriceMinor,
        lineTotalMinor: i.lineTotalMinor,
        note: i.note,
        options: i.options.map((o) => ({ name: o.nameSnapshot, priceDeltaMinor: o.priceDeltaMinor }))
      }))
    : originalItems.map((i) => ({
        id: i.id,
        name: i.nameSnapshot,
        quantity: i.quantity,
        unitPriceMinor: i.unitPriceMinor,
        lineTotalMinor: i.lineTotalMinor,
        note: i.note,
        options: i.options.map((o) => ({ name: o.nameSnapshot, priceDeltaMinor: o.priceDeltaMinor }))
      }));

  // قبل الاعتماد نعرض طلب الزبون الأصلي كما أرسله — لا تعديلات الكاشير المؤقتة
  const totalMinor = useInvoice
    ? order.invoice!.totalMinor
    : originalItems.reduce((sum, item) => sum + item.lineTotalMinor, 0);

  const canAddItems =
    order.channel === ORDER_CHANNEL.DINE_IN &&
    CUSTOMER_ADDITION_STATUSES.includes(order.status) &&
    !order.invoice?.lockedAt;

  return {
    orderNumber: order.orderNumber,
    status: order.status,
    channel: order.channel,
    paymentStatus: order.paymentStatus,
    tableNumber: order.table?.number ?? null,
    tableId: order.tableId,
    deliveryName: order.deliveryName,
    deliveryPhone: order.deliveryPhone,
    deliveryAddress: order.deliveryAddress,
    deliveryStatus: order.deliveryStatus,
    driverName: order.driverName,
    deliveryStartedAt: order.deliveryStartedAt?.toISOString() ?? null,
    deliveryOutAt: order.deliveryOutAt?.toISOString() ?? null,
    deliveryCompletedAt: order.deliveryCompletedAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    paidAt: order.paidAt?.toISOString() ?? null,
    note: order.note,
    totalMinor,
    items,
    canAddItems,
    additionsPending: order.pendingAdditionCount > 0
  };
}

/**
 * استعادة جلسة طلب طاولة نشط عبر رقم الطاولة ورمز الدخول (4 أرقام).
 */
export async function resumeTableOrder(
  branchId: string,
  tableNumber: number,
  pin: string
): Promise<{ publicToken: string; orderNumber: number; tableNumber: number }> {
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    throw new AppError("رمز الطاولة يجب أن يكون 4 أرقام", 422, "BAD_PIN");
  }

  const table = await db.diningTable.findFirst({
    where: { branchId, number: tableNumber, isActive: true }
  });
  if (!table) {
    throw new AppError("رقم الطاولة غير موجود", 404, "TABLE_NOT_FOUND");
  }

  const order = await db.order.findFirst({
    where: {
      branchId,
      tableId: table.id,
      channel: ORDER_CHANNEL.DINE_IN,
      status: { not: ORDER_STATUS.PAID }
    },
    orderBy: { createdAt: "desc" }
  });

  if (!order) {
    throw new AppError("لا يوجد طلب نشط لهذه الطاولة حالياً", 404, "NO_ACTIVE_ORDER");
  }
  if (!order.tablePinHash) {
    throw new AppError("هذا الطلب لا يملك رمز استعادة", 403, "NO_PIN");
  }

  const matched = await bcrypt.compare(cleanPin, order.tablePinHash);
  if (!matched) {
    throw new AppError("رمز الطاولة غير صحيح", 401, "BAD_PIN");
  }

  return {
    publicToken: order.publicToken,
    orderNumber: order.orderNumber,
    tableNumber: table.number
  };
}

/**
 * استعادة جلسة طلب توصيل عبر رمز المتابعة فقط (4 أرقام، بدون رقم طاولة).
 */
export async function resumeDeliveryOrder(
  branchId: string,
  pin: string
): Promise<{ publicToken: string; orderNumber: number }> {
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    throw new AppError("رمز التوصيل يجب أن يكون 4 أرقام", 422, "BAD_PIN");
  }

  const orders = await db.order.findMany({
    where: {
      branchId,
      channel: ORDER_CHANNEL.DELIVERY,
      paymentStatus: PAYMENT_STATUS.PAID,
      deliveryPinHash: { not: null },
      deliveryStatus: { not: DELIVERY_STATUS.DELIVERED }
    },
    orderBy: { createdAt: "desc" }
  });

  for (const order of orders) {
    if (order.deliveryPinHash && (await bcrypt.compare(cleanPin, order.deliveryPinHash))) {
      return {
        publicToken: order.publicToken,
        orderNumber: order.orderNumber
      };
    }
  }

  throw new AppError("رمز التوصيل غير صحيح أو لا يوجد طلب توصيل نشط", 404, "BAD_DELIVERY_PIN");
}
