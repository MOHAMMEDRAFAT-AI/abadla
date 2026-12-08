import type { TableInterventionKind, TableStatus } from "@/lib/tables";

export type CashierTableOrder = {
  id: string;
  orderNumber: number;
  status: string;
  channel: string;
  totalMinor: number;
  itemsCount: number;
  createdAt: string;
  confirmedAt: string | null;
  pendingAdditionCount: number;
};

export type CashierTable = {
  id: string;
  number: number;
  label: string | null;
  status: TableStatus;
  isOccupied: boolean;
  activeOrder: CashierTableOrder | null;
};

export type CashierTablesSummary = {
  total: number;
  available: number;
  occupied: number;
  awaitingPayment: number;
};

/** طاولة تحتاج تدخلاً الآن، مع سبب التنبيه ووقت آخر تفاعل على طلبها. */
export type CashierTableIntervention = {
  tableId: string;
  tableNumber: number;
  tableLabel: string | null;
  orderId: string;
  orderNumber: number;
  status: string;
  totalMinor: number;
  itemsCount: number;
  lastActivityAt: string;
  minutesSinceActivity: number;
  kinds: TableInterventionKind[];
  primaryKind: TableInterventionKind;
  minutesByKind: Partial<Record<TableInterventionKind, number>>;
};

export type CashierTablesBoard = {
  tables: CashierTable[];
  summary: CashierTablesSummary;
  interventions: CashierTableIntervention[];
};
