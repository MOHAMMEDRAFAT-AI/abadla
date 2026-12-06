export type PublicOrderItem = {
  id: string;
  name: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  note: string | null;
  options: { name: string; priceDeltaMinor: number }[];
};

export type PublicOrderView = {
  orderNumber: number;
  status: string;
  channel: string;
  paymentStatus: string;
  tableNumber: number | null;
  tableId: string | null;
  deliveryName: string | null;
  deliveryPhone: string | null;
  deliveryAddress: string | null;
  deliveryStatus: string | null;
  driverName: string | null;
  deliveryStartedAt: string | null;
  deliveryOutAt: string | null;
  deliveryCompletedAt: string | null;
  createdAt: string;
  confirmedAt: string | null;
  deliveredAt: string | null;
  paidAt: string | null;
  note: string | null;
  totalMinor: number;
  items: PublicOrderItem[];
  /** يستطيع الزبون إضافة أصناف بعد التأكيد وحتى الدفع (لطلبات الصالة فقط) */
  canAddItems: boolean;
  /** توجد إضافة أرسلها الزبون ولم يؤكدها الكاشير بعد */
  additionsPending: boolean;
};
