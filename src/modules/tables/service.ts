import "server-only";
import { db } from "@/lib/db";
import { ORDER_CHANNEL, ORDER_STATUS } from "@/lib/constants";
import {
  assessTableIntervention,
  deriveTableStatus,
  TABLE_INTERVENTION_PRIORITY
} from "@/lib/tables";
import type {
  CashierTable,
  CashierTableIntervention,
  CashierTablesBoard,
  CashierTablesSummary
} from "./types";

export type {
  CashierTable,
  CashierTableIntervention,
  CashierTableOrder,
  CashierTablesBoard,
  CashierTablesSummary
} from "./types";

/**
 * لوحة الطاولات: الحالة مشتقة من الطلبات النشطة، وليست حقيقة مخزّنة في الواجهة.
 * الطلب المدفوع لا يظهر هنا، لذلك تتحرر الطاولة تلقائياً بعد الدفع.
 * كما نستخرج الطاولات التي يحتاج طلبها تدخلاً الآن (تأكيد/تسليم/دفع/إضافات).
 */
export async function getCashierTablesBoard(branchId: string): Promise<CashierTablesBoard> {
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
        deliveredAt: true,
        paidAt: true,
        pendingAdditionCount: true,
        pendingAdditionAt: true,
        updatedAt: true,
        invoice: {
          select: {
            totalMinor: true,
            lockedAt: true,
            status: true,
            updatedAt: true,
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

  const now = new Date();
  const cashierTables: CashierTable[] = [];
  const interventions: CashierTableIntervention[] = [];

  for (const table of tables) {
    const order = byTable.get(table.id) ?? null;
    const status = deriveTableStatus({
      orderStatus: order?.status ?? null,
      invoiceLocked: order?.invoice?.lockedAt != null
    });

    cashierTables.push({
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
    });

    if (!order) continue;

    const assessment = assessTableIntervention({
      status: order.status,
      pendingAdditionCount: order.pendingAdditionCount,
      createdAt: order.createdAt,
      confirmedAt: order.confirmedAt,
      deliveredAt: order.deliveredAt,
      pendingAdditionAt: order.pendingAdditionAt,
      orderUpdatedAt: order.updatedAt,
      invoiceUpdatedAt: order.invoice?.updatedAt ?? null,
      paidAt: order.paidAt,
      now
    });

    if (!assessment.primary) continue;

    interventions.push({
      tableId: table.id,
      tableNumber: table.number,
      tableLabel: table.label,
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      totalMinor: order.invoice?.totalMinor ?? 0,
      itemsCount: order.invoice?._count.items ?? 0,
      lastActivityAt: assessment.lastActivityAt.toISOString(),
      minutesSinceActivity: assessment.minutesSinceActivity,
      kinds: assessment.kinds,
      primaryKind: assessment.primary,
      minutesByKind: assessment.minutesByKind
    });
  }

  // الأكثر إلحاحاً أولاً: أولوية نوع التنبيه ثم الأقدم منذ آخر تفاعل.
  interventions.sort((a, b) => {
    const priority =
      TABLE_INTERVENTION_PRIORITY.indexOf(a.primaryKind) -
      TABLE_INTERVENTION_PRIORITY.indexOf(b.primaryKind);
    if (priority !== 0) return priority;
    return b.minutesSinceActivity - a.minutesSinceActivity;
  });

  return {
    tables: cashierTables,
    summary: summarizeTables(cashierTables),
    interventions
  };
}

/** يعيد قائمة الطاولات فقط (متوافق مع الاستدعاءات القديمة). */
export async function getCashierTables(branchId: string): Promise<CashierTable[]> {
  return (await getCashierTablesBoard(branchId)).tables;
}

export function summarizeTables(tables: CashierTable[]): CashierTablesSummary {
  return {
    total: tables.length,
    available: tables.filter((table) => table.status === "AVAILABLE").length,
    occupied: tables.filter((table) => table.status === "OCCUPIED").length,
    awaitingPayment: tables.filter((table) => table.status === "AWAITING_PAYMENT").length
  };
}
