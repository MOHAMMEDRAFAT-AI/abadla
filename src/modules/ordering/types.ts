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
  tableNumber: number;
  tableId: string;
  createdAt: string;
  confirmedAt: string | null;
  deliveredAt: string | null;
  paidAt: string | null;
  note: string | null;
  totalMinor: number;
  items: PublicOrderItem[];
  /** يستطيع الزبون إضافة أصناف بعد التأكيد وحتى الدفع */
  canAddItems: boolean;
  /** توجد إضافة أرسلها الزبون ولم يؤكدها الكاشير بعد */
  additionsPending: boolean;
};
