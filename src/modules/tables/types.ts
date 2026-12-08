import type { TableStatus } from "@/lib/tables";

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
