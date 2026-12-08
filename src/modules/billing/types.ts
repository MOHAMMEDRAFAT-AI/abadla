export type CashierOrderSummary = {
  id: string;
  orderNumber: number;
  tableNumber: number | null;
  channel: string;
  paymentStatus: string;
  paymentProvider: string | null;
  deliveryName: string | null;
  deliveryPhone: string | null;
  deliveryAddress: string | null;
  deliveryStatus: string | null;
  driverName: string | null;
  status: string;
  createdAt: string;
  totalMinor: number;
  itemsCount: number;
  items: {
    id: string;
    name: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
    note: string | null;
    options: { name: string; priceDeltaMinor: number }[];
  }[];
  note: string | null;
  version: number;
  pendingAdditionCount: number;
};

export type CashierOrderDetail = {
  order: {
    id: string;
    orderNumber: number;
    status: string;
    channel: string;
    paymentStatus: string;
    paymentProvider: string | null;
    note: string | null;
    createdAt: string;
    confirmedAt: string | null;
    deliveredAt: string | null;
    paidAt: string | null;
    paidByName: string | null;
    pendingAdditionCount: number;
    tableNumber: number | null;
    tableLabel: string | null;
    deliveryName: string | null;
    deliveryPhone: string | null;
    deliveryAddress: string | null;
    deliveryStatus: string | null;
    driverName: string | null;
    deliveryStartedAt: string | null;
    deliveryOutAt: string | null;
    deliveryCompletedAt: string | null;
    publicToken: string;
  };
  originalItems: {
    id: string;
    menuItemId: string;
    name: string;
    unitPriceMinor: number;
    quantity: number;
    lineTotalMinor: number;
    note: string | null;
    options: { id: string; optionId: string | null; name: string; groupName: string; priceDeltaMinor: number }[];
  }[];
  invoice: {
    id: string;
    status: string;
    subtotalMinor: number;
    discountMinor: number;
    totalMinor: number;
    note: string | null;
    version: number;
    lockedAt: string | null;
    issuedAt: string | null;
    paidAt: string | null;
    confirmedByName: string | null;
    items: {
      id: string;
      menuItemId: string | null;
      name: string;
      unitPriceMinor: number;
      quantity: number;
      lineTotalMinor: number;
      note: string | null;
      source: string;
      options: { id: string; optionId: string | null; name: string; groupName: string; priceDeltaMinor: number }[];
    }[];
  } | null;
};

export type EditableLine = {
  key: string;
  menuItemId: string;
  name: string;
  imageUrl: string | null;
  unitPriceMinor: number;
  quantity: number;
  note: string;
  options: { id: string; optionId: string | null; name: string; groupName: string; priceDeltaMinor: number }[];
  source: "CUSTOMER" | "CUSTOMER_ADDED" | "CASHIER_ADDED";
};
