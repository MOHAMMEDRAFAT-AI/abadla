import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http";
import { DELIVERY_STATUS, EDITABLE_ORDER_STATUSES, ORDER_CHANNEL, ORDER_STATUS, PAYMENT_STATUS } from "@/lib/constants";
import { toBusinessDate, validateSplitPayments } from "@/lib/finance";
import { isDiscountValid } from "@/lib/tables";
import { priceLines, type CreateOrderItemInput } from "@/modules/ordering/service";
import { getFinanceSettings } from "@/modules/finance/settings";
import { postSalePayments } from "@/modules/finance/ledger";
import type { SessionUser } from "@/lib/auth";
import type { CashierOrderDetail, CashierOrderSummary } from "./types";

export type { CashierOrderDetail, CashierOrderSummary } from "./types";

export async function getQueue(branchId: string, status?: string): Promise<CashierOrderSummary[]> {
  const orders = await db.order.findMany({
    where: {
      branchId,
      OR: [
        { channel: ORDER_CHANNEL.DINE_IN },
        // طلبات التوصيل المدفوعة، وأي طلب توصيل أنشأه الكاشير من نقطة البيع (غير مدفوع بعد)
        {
          channel: ORDER_CHANNEL.DELIVERY,
          OR: [{ paymentStatus: PAYMENT_STATUS.PAID }, { createdByUserId: { not: null } }]
        }
      ],
      ...(status
        ? { status }
        : {
            status: {
              in: [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.DELIVERED]
            }
          })
    },
    orderBy: [{ createdAt: "asc" }],
    include: {
      table: true,
      items: { include: { options: true }, orderBy: { id: "asc" } },
      invoice: {
        select: {
          totalMinor: true,
          version: true,
          _count: { select: { items: true } },
          payments: {
            where: { status: "COMPLETED" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { provider: true, method: true }
          }
        }
      }
    }
  });

  return orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.table?.number ?? null,
    channel: order.channel,
    paymentStatus: order.paymentStatus,
    paymentProvider: order.invoice?.payments[0]?.provider ?? null,
    deliveryName: order.deliveryName,
    deliveryPhone: order.deliveryPhone,
    deliveryAddress: order.deliveryAddress,
    deliveryStatus: order.deliveryStatus,
    driverName: order.driverName,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    totalMinor: order.invoice?.totalMinor ?? 0,
    itemsCount: order.invoice?._count.items ?? 0,
    items: order.items.map((item) => ({
      id: item.id,
      name: item.nameSnapshot,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      lineTotalMinor: item.lineTotalMinor,
      note: item.note,
      options: item.options.map((o) => ({
        name: o.nameSnapshot,
        priceDeltaMinor: o.priceDeltaMinor
      }))
    })),
    note: order.note,
    version: order.invoice?.version ?? 1,
    pendingAdditionCount: order.pendingAdditionCount
  }));
}

export async function getCashierOrder(branchId: string, orderId: string): Promise<CashierOrderDetail> {
  const order = await db.order.findFirst({
    where: { id: orderId, branchId },
    include: {
      table: true,
      paidBy: { select: { name: true } },
      items: { include: { options: true } },
      invoice: {
        include: {
          confirmedBy: { select: { name: true } },
          payments: { where: { status: "COMPLETED" }, orderBy: { createdAt: "desc" }, take: 1 },
          items: { include: { options: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }
        }
      }
    }
  });

  if (!order) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");

  return {
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      channel: order.channel,
      paymentStatus: order.paymentStatus,
      paymentProvider: order.invoice?.payments?.[0]?.provider ?? null,
      note: order.note,
      createdAt: order.createdAt.toISOString(),
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      paidAt: order.paidAt?.toISOString() ?? null,
      paidByName: order.paidBy?.name ?? null,
      pendingAdditionCount: order.pendingAdditionCount,
      tableNumber: order.table?.number ?? null,
      tableLabel: order.table?.label ?? null,
      deliveryName: order.deliveryName,
      deliveryPhone: order.deliveryPhone,
      deliveryAddress: order.deliveryAddress,
      deliveryStatus: order.deliveryStatus,
      driverName: order.driverName,
      deliveryStartedAt: order.deliveryStartedAt?.toISOString() ?? null,
      deliveryOutAt: order.deliveryOutAt?.toISOString() ?? null,
      deliveryCompletedAt: order.deliveryCompletedAt?.toISOString() ?? null,
      publicToken: order.publicToken
    },
    originalItems: order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.nameSnapshot,
      unitPriceMinor: item.unitPriceMinor,
      quantity: item.quantity,
      lineTotalMinor: item.lineTotalMinor,
      note: item.note,
      options: item.options.map((o) => ({
        id: o.id,
        optionId: o.optionId,
        name: o.nameSnapshot,
        groupName: o.groupNameSnapshot,
        priceDeltaMinor: o.priceDeltaMinor
      }))
    })),
    invoice: order.invoice
      ? {
          id: order.invoice.id,
          status: order.invoice.status,
          subtotalMinor: order.invoice.subtotalMinor,
          discountMinor: order.invoice.discountMinor,
          totalMinor: order.invoice.totalMinor,
          note: order.invoice.note,
          version: order.invoice.version,
          lockedAt: order.invoice.lockedAt?.toISOString() ?? null,
          issuedAt: order.invoice.issuedAt?.toISOString() ?? null,
          paidAt: order.invoice.paidAt?.toISOString() ?? null,
          confirmedByName: order.invoice.confirmedBy?.name ?? null,
          items: order.invoice.items.map((item) => ({
            id: item.id,
            menuItemId: item.menuItemId,
            name: item.nameSnapshot,
            unitPriceMinor: item.unitPriceMinor,
            quantity: item.quantity,
            lineTotalMinor: item.lineTotalMinor,
            note: item.note,
            source: item.source,
            options: item.options.map((o) => ({
              id: o.id,
              optionId: o.optionId,
              name: o.nameSnapshot,
              groupName: o.groupNameSnapshot,
              priceDeltaMinor: o.priceDeltaMinor
            }))
          }))
        }
      : null
  };
}

// نطابق الأصل بالصنف والخيارات فقط — تعديل الملاحظة لا يحوّل البند إلى «أضافه الكاشير»
function lineKey(menuItemId: string, optionIds: string[]) {
  return `${menuItemId}|${[...optionIds].sort().join(",")}`;
}

export async function updateInvoice(
  branchId: string,
  orderId: string,
  actor: SessionUser,
  input: { items: (CreateOrderItemInput & { source?: string })[]; note?: string | null; discountMinor?: number }
) {
  // نقرأ الطلب الأصلي لحفظ أسعار الزبون وقت الطلب (لقطات الأسعار)
  const originalOrder = await db.order.findFirst({
    where: { id: orderId, branchId },
    include: { items: { include: { options: true } } }
  });
  if (!originalOrder) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");

  const originalPrices = new Map<string, number>();
  const originalSignatures = new Set<string>();
  const originalQuantities = new Map<string, number>();
  for (const item of originalOrder.items) {
    const key = lineKey(
      item.menuItemId,
      item.options.map((o) => o.optionId ?? "").filter(Boolean)
    );
    originalPrices.set(key, item.unitPriceMinor);
    originalSignatures.add(key);
    originalQuantities.set(key, (originalQuantities.get(key) ?? 0) + item.quantity);
  }

  const lines = await priceLines(branchId, input.items, {
    allowedUnavailableKeys: originalSignatures,
    maxQuantityByKey: originalQuantities
  });
  // البنود الأصلية تحتفظ بسعرها القديم؛ البنود المضافة تُسعَّر بسعر القائمة الحالي
  for (const line of lines) {
    const key = lineKey(line.menuItemId, line.options.map((o) => o.optionId));
    const originalPrice = originalPrices.get(key);
    if (originalPrice !== undefined) {
      line.unitPriceMinor = originalPrice;
      line.lineTotalMinor = originalPrice * line.quantity;
    }
  }

  const subtotal = lines.reduce((sum, l) => sum + l.lineTotalMinor, 0);
  const note = input.note?.trim().slice(0, 500) || null;

  const invoice = await db.$transaction(async (tx) => {
    // نقرأ داخل المعاملة حتى لا يتسلل تعديل بعد اعتماد الفاتورة
    const current = await tx.order.findFirst({
      where: { id: orderId, branchId },
      include: { invoice: true, items: { include: { options: true } } }
    });
    if (!current || !current.invoice) throw new AppError("الفاتورة غير موجودة", 404, "NOT_FOUND");
    if (!EDITABLE_ORDER_STATUSES.includes(current.status) || current.invoice.lockedAt) {
      throw new AppError("الفاتورة مدفوعة ومقفلة ولا يمكن تعديلها", 409, "INVOICE_LOCKED");
    }

    const discountMinor = input.discountMinor ?? current.invoice.discountMinor;
    if (!isDiscountValid(subtotal, discountMinor)) {
      throw new AppError("قيمة الخصم غير صالحة أو تتجاوز المجموع الفرعي", 422, "BAD_DISCOUNT");
    }
    const totalMinor = subtotal - discountMinor;

    // تحديد أي البنود أصلية من الزبون وأيها أضافها الكاشير
    const originalKeys = new Map<string, number>();
    for (const item of current.items) {
      const key = lineKey(
        item.menuItemId,
        item.options.map((o) => o.optionId ?? "").filter(Boolean)
      );
      originalKeys.set(key, (originalKeys.get(key) ?? 0) + item.quantity);
    }

    const validSources = new Set(["CUSTOMER", "CASHIER_ADDED", "CUSTOMER_ADDED"]);
    const sources: string[] = [];
    for (const [index, line] of lines.entries()) {
      const requested = input.items[index]?.source;
      if (requested && validSources.has(requested)) {
        sources.push(requested);
        continue;
      }
      const key = lineKey(line.menuItemId, line.options.map((o) => o.optionId));
      const remaining = originalKeys.get(key) ?? 0;
      if (remaining > 0) {
        originalKeys.set(key, Math.max(0, remaining - line.quantity));
        sources.push("CUSTOMER");
      } else {
        sources.push("CASHIER_ADDED");
      }
    }

    // حارس ذرّي: لا نحدّث إلا فاتورة ما زالت مفتوحة
    const changed = await tx.invoice.updateMany({
      where: { id: current.invoice.id, lockedAt: null },
      data: {
        subtotalMinor: subtotal,
        discountMinor,
        totalMinor,
        note,
        version: { increment: 1 }
      }
    });
    if (changed.count !== 1) {
      throw new AppError("الفاتورة مدفوعة ومقفلة ولا يمكن تعديلها", 409, "INVOICE_LOCKED");
    }

    // حفظ الفاتورة يعني أن الكاشير راجع أي إضافات معلّقة من الزبون
    if (current.pendingAdditionCount > 0) {
      await tx.order.update({
        where: { id: orderId },
        data: { pendingAdditionCount: 0, pendingAdditionAt: null }
      });
    }

    await tx.invoiceItem.deleteMany({ where: { invoiceId: current.invoice.id } });

    for (const [index, line] of lines.entries()) {
      await tx.invoiceItem.create({
        data: {
          invoiceId: current.invoice.id,
          menuItemId: line.menuItemId,
          nameSnapshot: line.name,
          unitPriceMinor: line.unitPriceMinor,
          quantity: line.quantity,
          note: line.note,
          lineTotalMinor: line.lineTotalMinor,
          source: sources[index],
          sortOrder: index,
          options: {
            create: line.options.map((o) => ({
              optionId: o.optionId,
              groupNameSnapshot: o.groupName,
              nameSnapshot: o.name,
              priceDeltaMinor: o.priceDeltaMinor
            }))
          }
        }
      });
    }

    const updated = await tx.invoice.findUniqueOrThrow({ where: { id: current.invoice.id } });

    await tx.invoiceEdit.create({
      data: {
        invoiceId: updated.id,
        actorUserId: actor.id,
        action: "ITEMS_UPDATED",
        payloadJson: JSON.stringify({
          totalMinor,
          discountMinor,
          items: lines.map((l) => ({
            name: l.name,
            quantity: l.quantity,
            unitPriceMinor: l.unitPriceMinor
          }))
        })
      }
    });

    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "Invoice",
        entityId: updated.id,
        action: "INVOICE_UPDATED",
        beforeJson: JSON.stringify({
          totalMinor: current.invoice.totalMinor,
          discountMinor: current.invoice.discountMinor
        }),
        afterJson: JSON.stringify({ totalMinor, discountMinor })
      }
    });

    return updated;
  }, { maxWait: 5000, timeout: 20000 });

  return { version: invoice.version, totalMinor: invoice.totalMinor };
}

export async function confirmOrder(
  branchId: string,
  orderId: string,
  actor: SessionUser
) {
  const result = await db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, branchId },
      include: { invoice: { include: { items: true } } }
    });
    if (!order) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
    if (!order.invoice) throw new AppError("الفاتورة غير موجودة", 404, "NOT_FOUND");
    if (order.status !== ORDER_STATUS.PENDING || order.invoice.lockedAt) {
      throw new AppError("تم تأكيد هذا الطلب مسبقاً", 409, "ALREADY_CONFIRMED");
    }
    if (order.invoice.items.length === 0) {
      throw new AppError("لا يمكن تأكيد فاتورة فارغة", 422, "EMPTY_INVOICE");
    }

    const subtotal = order.invoice.items.reduce((sum, item) => sum + item.lineTotalMinor, 0);
    const total = subtotal - order.invoice.discountMinor;
    const now = new Date();

    const changed = await tx.order.updateMany({
      where: { id: orderId, status: ORDER_STATUS.PENDING },
      data: { status: ORDER_STATUS.CONFIRMED, confirmedAt: now }
    });
    if (changed.count !== 1) {
      throw new AppError("تم تأكيد هذا الطلب مسبقاً", 409, "ALREADY_CONFIRMED");
    }

    await tx.invoice.update({
      where: { id: order.invoice.id },
      data: {
        status: "ISSUED",
        subtotalMinor: subtotal,
        totalMinor: total,
        issuedAt: now,
        confirmedByUserId: actor.id
      }
    });

    await tx.invoiceEdit.create({
      data: {
        invoiceId: order.invoice.id,
        actorUserId: actor.id,
        action: "CONFIRMED",
        payloadJson: JSON.stringify({ totalMinor: total, confirmedBy: actor.name })
      }
    });

    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "Order",
        entityId: orderId,
        action: "ORDER_CONFIRMED",
        beforeJson: JSON.stringify({ status: ORDER_STATUS.PENDING }),
        afterJson: JSON.stringify({ status: ORDER_STATUS.CONFIRMED, totalMinor: total })
      }
    });

    return { totalMinor: total };
  });

  return result;
}

export async function deliverOrder(branchId: string, orderId: string, actor: SessionUser) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, branchId },
      include: { invoice: true }
    });
    if (!order) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
    if (order.status === ORDER_STATUS.PAID) {
      throw new AppError("الفاتورة مدفوعة ومقفلة", 409, "ALREADY_PAID");
    }
    if (order.status === ORDER_STATUS.DELIVERED) {
      throw new AppError("تم تسليم هذا الطلب مسبقاً", 409, "ALREADY_DELIVERED");
    }
    if (order.status !== ORDER_STATUS.CONFIRMED) {
      throw new AppError("لا يمكن تسليم طلب لم يتم تأكيده", 409, "NOT_CONFIRMED");
    }

    const now = new Date();
    const changed = await tx.order.updateMany({
      where: { id: orderId, status: ORDER_STATUS.CONFIRMED },
      data: {
        status: ORDER_STATUS.DELIVERED,
        deliveredAt: now,
        deliveredByUserId: actor.id
      }
    });
    if (changed.count !== 1) {
      throw new AppError("تم تسليم هذا الطلب مسبقاً", 409, "ALREADY_DELIVERED");
    }

    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "Order",
        entityId: orderId,
        action: "ORDER_DELIVERED",
        beforeJson: JSON.stringify({ status: ORDER_STATUS.CONFIRMED }),
        afterJson: JSON.stringify({ status: ORDER_STATUS.DELIVERED })
      }
    });

    return { deliveredAt: now.toISOString() };
  });
}

/** تأكيد الإضافات التي أرسلها الزبون بعد اعتماد الطلب. */
export async function confirmOrderAdditions(
  branchId: string,
  orderId: string,
  actor: SessionUser
) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, branchId },
      include: { invoice: true }
    });
    if (!order) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
    if (!order.invoice) throw new AppError("الفاتورة غير موجودة", 404, "NOT_FOUND");
    if (order.status === ORDER_STATUS.PAID || order.invoice.lockedAt) {
      throw new AppError("الفاتورة مدفوعة ومقفلة", 409, "INVOICE_LOCKED");
    }

    const confirmed = order.pendingAdditionCount;
    if (confirmed === 0) return { confirmed: 0 };

    await tx.order.update({
      where: { id: orderId },
      data: { pendingAdditionCount: 0, pendingAdditionAt: null }
    });

    await tx.invoiceEdit.create({
      data: {
        invoiceId: order.invoice.id,
        actorUserId: actor.id,
        action: "ADDITIONS_CONFIRMED",
        payloadJson: JSON.stringify({ count: confirmed, confirmedBy: actor.name })
      }
    });

    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "Order",
        entityId: orderId,
        action: "ORDER_ADDITIONS_CONFIRMED",
        afterJson: JSON.stringify({ confirmed })
      }
    });

    return { confirmed };
  });
}

/** تحويل الفاتورة إلى «تم الدفع» وقفلها نهائياً، مع دعم الدفع الهجين. */
export async function markOrderPaid(
  branchId: string,
  orderId: string,
  actor: SessionUser,
  method: "CASH" | "CARD" = "CASH",
  options?: {
    discountMinor?: number;
    payments?: { methodKey: string; amountMinor: number }[];
  }
) {
  const settings = await getFinanceSettings(branchId);
  const businessDate = toBusinessDate(
    new Date(),
    settings.businessDayStartHour,
    settings.timeZone
  );

  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, branchId },
      include: { invoice: true }
    });
    if (!order) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
    if (!order.invoice) throw new AppError("الفاتورة غير موجودة", 404, "NOT_FOUND");
    if (order.status === ORDER_STATUS.PAID || order.invoice.lockedAt) {
      throw new AppError("تم دفع هذه الفاتورة مسبقاً", 409, "ALREADY_PAID");
    }
    if (order.status !== ORDER_STATUS.CONFIRMED && order.status !== ORDER_STATUS.DELIVERED) {
      throw new AppError("لا يمكن الدفع قبل تأكيد الطلب", 409, "NOT_CONFIRMED");
    }
    if (order.pendingAdditionCount > 0) {
      throw new AppError(
        "يوجد إضافة من الزبون بانتظار التأكيد — أكّد الإضافة قبل الدفع",
        409,
        "ADDITION_PENDING"
      );
    }

    const subtotalMinor = order.invoice.subtotalMinor;
    const discountMinor = options?.discountMinor ?? order.invoice.discountMinor;
    if (!isDiscountValid(subtotalMinor, discountMinor)) {
      throw new AppError("قيمة الخصم غير صالحة أو تتجاوز المجموع الفرعي", 422, "BAD_DISCOUNT");
    }
    const totalMinor = subtotalMinor - discountMinor;

    const requestedPayments =
      options?.payments && options.payments.length > 0
        ? options.payments.map((payment) => ({
            method: payment.methodKey,
            amountMinor: payment.amountMinor
          }))
        : [{ method, amountMinor: totalMinor }];
    const validation = validateSplitPayments(requestedPayments, totalMinor);
    if (!validation.ok) {
      throw new AppError(validation.error, 422, "PAYMENT_TOTAL_MISMATCH");
    }

    const now = new Date();
    const changed = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data: {
        status: ORDER_STATUS.PAID,
        paymentStatus: PAYMENT_STATUS.PAID,
        paidAt: now,
        paidByUserId: actor.id
      }
    });
    if (changed.count !== 1) {
      throw new AppError("تم دفع هذه الفاتورة مسبقاً", 409, "ALREADY_PAID");
    }

    await tx.invoice.update({
      where: { id: order.invoice.id },
      data: {
        status: "ISSUED",
        subtotalMinor,
        discountMinor,
        totalMinor,
        issuedAt: order.invoice.issuedAt ?? now,
        confirmedByUserId: order.invoice.confirmedByUserId ?? actor.id,
        lockedAt: now,
        paidAt: now
      }
    });

    const paymentResult = await postSalePayments(tx, {
      branchId,
      orderId,
      invoiceId: order.invoice.id,
      actorUserId: actor.id,
      businessDate,
      payments: validation.payments.map((payment) => ({
        methodKey: payment.method,
        amountMinor: payment.amountMinor
      })),
      subtotalMinor,
      discountMinor,
      idempotencyPrefix: `sale:${orderId}`
    });

    await tx.invoiceEdit.create({
      data: {
        invoiceId: order.invoice.id,
        actorUserId: actor.id,
        action: "PAID",
        payloadJson: JSON.stringify({
          subtotalMinor,
          discountMinor,
          totalMinor,
          payments: validation.payments,
          paidBy: actor.name
        })
      }
    });

    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "Order",
        entityId: orderId,
        action: "ORDER_PAID",
        beforeJson: JSON.stringify({ status: order.status }),
        afterJson: JSON.stringify({
          status: ORDER_STATUS.PAID,
          subtotalMinor,
          discountMinor,
          totalMinor,
          payments: validation.payments
        })
      }
    });

    return {
      paidAt: now.toISOString(),
      subtotalMinor,
      discountMinor,
      totalMinor,
      payments: validation.payments,
      shiftId: paymentResult.shift?.id ?? null
    };
  });
}

export async function getReceipt(branchId: string, orderId: string) {
  const order = await db.order.findFirst({
    where: { id: orderId, branchId },
    include: {
      table: true,
      branch: true,
      invoice: {
        include: {
          confirmedBy: { select: { name: true } },
          items: {
            include: { options: true },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
          }
        }
      }
    }
  });
  if (!order) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
  if (!order.invoice || order.invoice.status !== "ISSUED") {
    throw new AppError("لا يمكن طباعة فاتورة غير معتمدة", 409, "NOT_ISSUED");
  }
  return order;
}

/** طابور طلبات التوصيل المدفوعة مسبقاً */
export async function getDeliveryQueue(branchId: string, deliveryStatus?: string): Promise<CashierOrderSummary[]> {
  const orders = await db.order.findMany({
    where: {
      branchId,
      channel: ORDER_CHANNEL.DELIVERY,
      paymentStatus: PAYMENT_STATUS.PAID,
      ...(deliveryStatus
        ? { deliveryStatus }
        : {
            deliveryStatus: {
              in: [
                DELIVERY_STATUS.PENDING,
                DELIVERY_STATUS.IN_PROGRESS,
                DELIVERY_STATUS.DELIVERED
              ]
            }
          })
    },
    orderBy: [{ createdAt: "desc" }],
    take: 80,
    include: {
      table: true,
      items: { include: { options: true }, orderBy: { id: "asc" } },
      invoice: {
        select: {
          totalMinor: true,
          version: true,
          _count: { select: { items: true } },
          payments: {
            where: { status: "COMPLETED" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { provider: true, method: true }
          }
        }
      }
    }
  });

  return orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.table?.number ?? null,
    channel: order.channel,
    paymentStatus: order.paymentStatus,
    paymentProvider: order.invoice?.payments[0]?.provider ?? null,
    deliveryName: order.deliveryName,
    deliveryPhone: order.deliveryPhone,
    deliveryAddress: order.deliveryAddress,
    deliveryStatus: order.deliveryStatus,
    driverName: order.driverName,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    totalMinor: order.invoice?.totalMinor ?? 0,
    itemsCount: order.invoice?._count.items ?? 0,
    items: order.items.map((item) => ({
      id: item.id,
      name: item.nameSnapshot,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      lineTotalMinor: item.lineTotalMinor,
      note: item.note,
      options: item.options.map((o) => ({
        name: o.nameSnapshot,
        priceDeltaMinor: o.priceDeltaMinor
      }))
    })),
    note: order.note,
    version: order.invoice?.version ?? 1,
    pendingAdditionCount: order.pendingAdditionCount
  }));
}

export async function acceptDeliveryOrder(branchId: string, orderId: string, actor: SessionUser) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, branchId, channel: ORDER_CHANNEL.DELIVERY }
    });
    if (!order) throw new AppError("طلب التوصيل غير موجود", 404, "NOT_FOUND");
    if (order.paymentStatus !== PAYMENT_STATUS.PAID) {
      throw new AppError("لم يُدفع هذا الطلب بعد", 409, "NOT_PAID");
    }
    if (order.deliveryStatus !== DELIVERY_STATUS.PENDING) {
      throw new AppError("تم قبول هذا الطلب مسبقاً", 409, "ALREADY_ACCEPTED");
    }
    const now = new Date();
    await tx.order.update({
      where: { id: orderId },
      data: {
        deliveryStatus: DELIVERY_STATUS.IN_PROGRESS,
        deliveryStartedAt: now,
        status: ORDER_STATUS.CONFIRMED,
        confirmedAt: order.confirmedAt ?? now
      }
    });
    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "Order",
        entityId: orderId,
        action: "DELIVERY_ACCEPTED"
      }
    });
    return { deliveryStatus: DELIVERY_STATUS.IN_PROGRESS };
  });
}

export async function dispatchDeliveryOrder(
  branchId: string,
  orderId: string,
  actor: SessionUser,
  driverName: string
) {
  const cleanDriver = driverName.trim().slice(0, 80);
  if (cleanDriver.length < 2) {
    throw new AppError("اسم عامل الدليفري مطلوب", 422, "DRIVER_REQUIRED");
  }
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, branchId, channel: ORDER_CHANNEL.DELIVERY }
    });
    if (!order) throw new AppError("طلب التوصيل غير موجود", 404, "NOT_FOUND");
    if (order.deliveryStatus !== DELIVERY_STATUS.IN_PROGRESS) {
      throw new AppError("لا يمكن تسليم هذا الطلب للدليفري قبل تأكيد الكاشير", 409, "INVALID_STATE");
    }
    const now = new Date();
    await tx.order.update({
      where: { id: orderId },
      data: {
        deliveryStatus: DELIVERY_STATUS.DELIVERED,
        driverName: cleanDriver,
        deliveryOutAt: now,
        deliveryCompletedAt: now,
        status: ORDER_STATUS.DELIVERED,
        deliveredAt: now,
        deliveredByUserId: actor.id
      }
    });
    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "Order",
        entityId: orderId,
        action: "DELIVERY_DELIVERED",
        afterJson: JSON.stringify({ driverName: cleanDriver })
      }
    });
    return { deliveryStatus: DELIVERY_STATUS.DELIVERED, driverName: cleanDriver };
  });
}

export async function getDashboardStats(branchId: string) {
  // بداية اليوم بتوقيت الرياض (UTC+3)
  const now = new Date();
  const riyadh = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const startOfDay = new Date(
    Date.UTC(
      riyadh.getUTCFullYear(),
      riyadh.getUTCMonth(),
      riyadh.getUTCDate()
    ) - 3 * 60 * 60 * 1000
  );

  const [
    pending,
    confirmed,
    deliveredToday,
    paidToday,
    deliveryNew,
    deliveryInProgress,
    deliveryDeliveredToday
  ] = await Promise.all([
    db.order.count({
      where: {
        branchId,
        status: ORDER_STATUS.PENDING,
        OR: [
          { channel: ORDER_CHANNEL.DINE_IN },
          {
            channel: ORDER_CHANNEL.DELIVERY,
            OR: [{ paymentStatus: PAYMENT_STATUS.PAID }, { createdByUserId: { not: null } }]
          }
        ]
      }
    }),
    db.order.count({ where: { branchId, status: ORDER_STATUS.CONFIRMED } }),
    db.order.count({
      where: {
        branchId,
        status: { in: [ORDER_STATUS.DELIVERED, ORDER_STATUS.PAID] },
        deliveredAt: { gte: startOfDay }
      }
    }),
    db.order.count({
      where: {
        branchId,
        status: ORDER_STATUS.PAID,
        paidAt: { gte: startOfDay }
      }
    }),
    db.order.count({
      where: {
        branchId,
        channel: ORDER_CHANNEL.DELIVERY,
        paymentStatus: PAYMENT_STATUS.PAID,
        deliveryStatus: DELIVERY_STATUS.PENDING
      }
    }),
    db.order.count({
      where: {
        branchId,
        channel: ORDER_CHANNEL.DELIVERY,
        paymentStatus: PAYMENT_STATUS.PAID,
        deliveryStatus: DELIVERY_STATUS.IN_PROGRESS
      }
    }),
    db.order.count({
      where: {
        branchId,
        channel: ORDER_CHANNEL.DELIVERY,
        deliveryStatus: DELIVERY_STATUS.DELIVERED,
        deliveryCompletedAt: { gte: startOfDay }
      }
    })
  ]);
  return {
    pending,
    confirmed,
    deliveredToday,
    paidToday,
    deliveryNew,
    deliveryInProgress,
    deliveryDeliveredToday
  };
}
