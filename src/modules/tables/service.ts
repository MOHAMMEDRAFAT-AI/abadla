import "server-only";
import { db } from "@/lib/db";
import { ORDER_CHANNEL, ORDER_STATUS } from "@/lib/constants";
import { deriveTableStatus } from "@/lib/tables";
import type { CashierTable, CashierTablesSummary } from "./types";

export type { CashierTable, CashierTableOrder, CashierTablesSummary } from "./types";

/**
 * لوحة الطاولات: الحالة مشتقة من الطلبات النشطة، وليست حقيقة مخزّنة في الواجهة.
 * الطلب المدفوع لا يظهر هنا، لذلك تتحرر الطاولة تلقائياً بعد الدفع.
 */
export async function getCashierTables(branchId: string): Promise<CashierTable[]> {
  const [tables, activeOrders] = await Promise.all([
    db.diningTable.findMany({
      where: { branchId, isActive: true },
      orderBy: { number: "asc" }
    }),
    db.order.findMany({
      where: {
        branchId,
        channel: ORDER_CHANNEL.DINE_IN,
        status: { not: ORDER_STATUS.PAID },
        tableId: { not: null }
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        channel: true,
        tableId: true,
        createdAt: true,
        confirmedAt: true,
        pendingAdditionCount: true,
        invoice: {
          select: {
            totalMinor: true,
            lockedAt: true,
            status: true,
            _count: { select: { items: true } }
          }
        }
      }
    })
  ]);

  // إن وُجدت بيانات قديمة مكررة، نعرض الأحدث ونبقي القيد الجديد يمنع التكرار مستقبلاً.
  const byTable = new Map<string, (typeof activeOrders)[number]>();
  for (const order of activeOrders) {
    if (order.tableId && !byTable.has(order.tableId)) byTable.set(order.tableId, order);
  }

  return tables.map((table) => {
    const order = byTable.get(table.id) ?? null;
    const status = deriveTableStatus({
      orderStatus: order?.status ?? null,
      invoiceLocked: order?.invoice?.lockedAt != null
    });
    return {
      id: table.id,
      number: table.number,
      label: table.label,
      status,
      isOccupied: status !== "AVAILABLE",
      activeOrder: order
        ? {
            id: order.id,
            orderNumber: order.orderNumber,
            status: order.status,
            channel: order.channel,
            totalMinor: order.invoice?.totalMinor ?? 0,
            itemsCount: order.invoice?._count.items ?? 0,
            createdAt: order.createdAt.toISOString(),
            confirmedAt: order.confirmedAt?.toISOString() ?? null,
            pendingAdditionCount: order.pendingAdditionCount
          }
        : null
    };
  });
}

export function summarizeTables(tables: CashierTable[]): CashierTablesSummary {
  return {
    total: tables.length,
    available: tables.filter((table) => table.status === "AVAILABLE").length,
    occupied: tables.filter((table) => table.status === "OCCUPIED").length,
    awaitingPayment: tables.filter((table) => table.status === "AWAITING_PAYMENT").length
  };
}
