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
  createdAt: string;
  confirmedAt: string | null;
  deliveredAt: string | null;
  note: string | null;
  totalMinor: number;
  items: PublicOrderItem[];
};
