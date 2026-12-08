export type FinanceMethodView = {
  id: string;
  key: string;
  name: string;
  kind: string;
  isCash: boolean;
  isActive: boolean;
  sortOrder: number;
};

export type ExpenseCategoryView = {
  id: string;
  key: string;
  name: string;
  group: string;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type ShiftView = {
  id: string;
  businessDate: string;
  status: string;
  employeeUserId: string;
  employeeName: string;
  receivedFromName: string | null;
  openedAt: string;
  closedAt: string | null;
  expectedOpeningMinor: number;
  countedOpeningMinor: number | null;
  openingDifferenceMinor: number | null;
  expectedClosingMinor: number | null;
  countedClosingMinor: number | null;
  closingDifferenceMinor: number | null;
  note: string | null;
  totals: {
    salesMinor: number;
    cashSalesMinor: number;
    refundsMinor: number;
    expensesMinor: number;
    cashExpensesMinor: number;
    depositsMinor: number;
    withdrawalsMinor: number;
    netCashChangeMinor: number;
    byMethod: MethodAmount[];
  };
};

export type MethodAmount = {
  key: string;
  name: string;
  isCash: boolean;
  amountMinor: number;
  percent: number;
};

export type ExpenseView = {
  id: string;
  description: string;
  categoryId: string;
  categoryName: string;
  categoryGroup: string;
  amountMinor: number;
  expenseDate: string;
  businessDate: string;
  actorUserId: string;
  actorName: string;
  vendor: string | null;
  paymentMethodKey: string | null;
  paymentMethodName: string | null;
  paymentMethodIsCash: boolean;
  notes: string | null;
  receiptUploadId: string | null;
  status: string;
  approvedByName: string | null;
  approvedAt: string | null;
  cancelledByName: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  cashShiftId: string | null;
  createdAt: string;
};

export type FinancialTransactionView = {
  id: string;
  reference: string;
  type: string;
  typeLabel: string;
  direction: "IN" | "OUT" | string;
  amountMinor: number;
  cashDeltaMinor: number;
  paymentMethodKey: string | null;
  paymentMethodName: string | null;
  businessDate: string;
  occurredAt: string;
  actorName: string | null;
  orderId: string | null;
  orderNumber: number | null;
  invoiceNumber: number | null;
  expenseId: string | null;
  expenseDescription: string | null;
  description: string | null;
  status: string;
  cashShiftId: string | null;
};

export type FinanceSnapshot = {
  businessDate: string;
  settings: { businessDayStartHour: number; timeZone: string; expenseAutoApprove: boolean };
  register: {
    id: string;
    name: string;
    openingBalanceMinor: number;
    openedAt: string;
  } | null;
  expectedCashMinor: number;
  openShift: ShiftView | null;
  lastClosedShift: ShiftView | null;
  methods: FinanceMethodView[];
};

export type DailySummary = {
  businessDate: string;
  from: string;
  to: string;
  salesMinor: number;
  refundsMinor: number;
  netSalesMinor: number;
  cashSalesMinor: number;
  expensesMinor: number;
  cashExpensesMinor: number;
  electronicExpensesMinor: number;
  netCollectionsMinor: number;
  cashDepositsMinor: number;
  cashWithdrawalsMinor: number;
  expectedCashMinor: number;
  openingBalanceMinor: number;
  ordersCount: number;
  paidOrdersCount: number;
  unpaidOrdersCount: number;
  averageInvoiceMinor: number;
  methodBreakdown: MethodAmount[];
  refundsByMethod: MethodAmount[];
  expensesByMethod: MethodAmount[];
  expensesByGroup: { key: string; name: string; amountMinor: number; percent: number }[];
  shifts: ShiftView[];
  lastShift: ShiftView | null;
  lastClosedShift: ShiftView | null;
  differences: {
    shiftId: string;
    employeeName: string;
    expectedMinor: number;
    countedMinor: number;
    differenceMinor: number;
    closedAt: string;
  }[];
};

export type MonthlyReport = {
  from: string;
  to: string;
  revenue: {
    salesMinor: number;
    refundsMinor: number;
    netSalesMinor: number;
    ordersCount: number;
    averageInvoiceMinor: number;
    byMethod: MethodAmount[];
    byChannel: { key: string; name: string; amountMinor: number; percent: number }[];
  };
  expenses: {
    totalMinor: number;
    byGroup: { key: string; name: string; amountMinor: number; percent: number }[];
    byCategory: { key: string; name: string; group: string; amountMinor: number; percent: number }[];
    byMethod: MethodAmount[];
    byEmployee: { key: string; name: string; amountMinor: number; percent: number }[];
  };
  netResultMinor: number;
  comparison: {
    from: string;
    to: string;
    revenueChangePercent: number | null;
    expensesChangePercent: number | null;
    netResultChangePercent: number | null;
    previous: {
      salesMinor: number;
      refundsMinor: number;
      expensesMinor: number;
      netResultMinor: number;
    };
  } | null;
};

export type TransactionListResult = {
  items: FinancialTransactionView[];
  total: number;
  totals: { inMinor: number; outMinor: number; cashDeltaMinor: number };
};

export type ExpenseListResult = {
  items: ExpenseView[];
  total: number;
  totalMinor: number;
};
