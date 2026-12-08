import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http";
import type { SessionUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import {
  EXPENSE_GROUP,
  EXPENSE_GROUP_LABEL,
  FINANCIAL_TX,
  FINANCIAL_TX_LABEL,
  addDaysToDateKey,
  businessDayRange,
  computeDifference,
  computeNetResult,
  monthBusinessRange,
  percentChange,
  toBusinessDate
} from "@/lib/finance";
import { getFinanceSettings } from "./settings";
import {
  assertBusinessDayWritable,
  createFinancialTransaction,
  getExpectedCash,
  getOpenShift,
  postOrderRefund,
  resolvePaymentMethod,
  writeAudit
} from "./ledger";
import type {
  DailySummary,
  ExpenseCategoryView,
  ExpenseListResult,
  ExpenseView,
  FinanceMethodView,
  FinanceSnapshot,
  FinancialTransactionView,
  MethodAmount,
  MonthlyReport,
  ShiftView,
  TransactionListResult
} from "./types";

type MethodTotals = Map<string, { name: string; isCash: boolean; amountMinor: number }>;

function addMethod(
  map: MethodTotals,
  key: string,
  name: string,
  isCash: boolean,
  amountMinor: number
) {
  const current = map.get(key) ?? { name, isCash, amountMinor: 0 };
  current.amountMinor += amountMinor;
  map.set(key, current);
}

function methodList(map: MethodTotals, totalMinor: number): MethodAmount[] {
  return [...map.entries()]
    .map(([key, value]) => ({
      key,
      name: value.name,
      isCash: value.isCash,
      amountMinor: value.amountMinor,
      percent: totalMinor > 0 ? (value.amountMinor / totalMinor) * 100 : 0
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

function groupList(
  map: Map<string, { name: string; amountMinor: number }>,
  totalMinor: number
) {
  return [...map.entries()]
    .map(([key, value]) => ({
      key,
      name: value.name,
      amountMinor: value.amountMinor,
      percent: totalMinor > 0 ? (value.amountMinor / totalMinor) * 100 : 0
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

function mapMethod(method: {
  id: string;
  key: string;
  name: string;
  kind: string;
  isCash: boolean;
  isActive: boolean;
  sortOrder: number;
}): FinanceMethodView {
  return {
    id: method.id,
    key: method.key,
    name: method.name,
    kind: method.kind,
    isCash: method.isCash,
    isActive: method.isActive,
    sortOrder: method.sortOrder
  };
}

function mapCategory(category: {
  id: string;
  key: string;
  name: string;
  group: string;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
}): ExpenseCategoryView {
  return {
    id: category.id,
    key: category.key,
    name: category.name,
    group: category.group,
    parentId: category.parentId,
    sortOrder: category.sortOrder,
    isActive: category.isActive
  };
}

function mapExpense(expense: {
  id: string;
  description: string;
  categoryId: string;
  amountMinor: number;
  expenseDate: Date;
  businessDate: string;
  actorUserId: string;
  vendor: string | null;
  paymentMethodKey: string | null;
  notes: string | null;
  receiptUploadId: string | null;
  status: string;
  approvedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  cashShiftId: string | null;
  createdAt: Date;
  category: { name: string; group: string };
  actor: { name: string };
  paymentMethod: { name: string; isCash: boolean } | null;
  approvedBy: { name: string } | null;
  cancelledBy: { name: string } | null;
}): ExpenseView {
  return {
    id: expense.id,
    description: expense.description,
    categoryId: expense.categoryId,
    categoryName: expense.category.name,
    categoryGroup: expense.category.group,
    amountMinor: expense.amountMinor,
    expenseDate: expense.expenseDate.toISOString(),
    businessDate: expense.businessDate,
    actorUserId: expense.actorUserId,
    actorName: expense.actor.name,
    vendor: expense.vendor,
    paymentMethodKey: expense.paymentMethodKey,
    paymentMethodName: expense.paymentMethod?.name ?? expense.paymentMethodKey,
    paymentMethodIsCash: expense.paymentMethod?.isCash ?? expense.paymentMethodKey === "CASH",
    notes: expense.notes,
    receiptUploadId: expense.receiptUploadId,
    status: expense.status,
    approvedByName: expense.approvedBy?.name ?? null,
    approvedAt: expense.approvedAt?.toISOString() ?? null,
    cancelledByName: expense.cancelledBy?.name ?? null,
    cancelledAt: expense.cancelledAt?.toISOString() ?? null,
    cancelReason: expense.cancelReason,
    cashShiftId: expense.cashShiftId,
    createdAt: expense.createdAt.toISOString()
  };
}

function mapTransaction(transaction: {
  id: string;
  reference: string;
  type: string;
  direction: string;
  amountMinor: number;
  cashDeltaMinor: number;
  paymentMethodKey: string | null;
  businessDate: string;
  occurredAt: Date;
  description: string | null;
  status: string;
  cashShiftId: string | null;
  actor: { name: string } | null;
  paymentMethod: { name: string } | null;
  order: { id: string; orderNumber: number } | null;
  invoice: { invoiceNumber: number } | null;
  expense: { id: string; description: string } | null;
}): FinancialTransactionView {
  return {
    id: transaction.id,
    reference: transaction.reference,
    type: transaction.type,
    typeLabel: FINANCIAL_TX_LABEL[transaction.type] ?? transaction.type,
    direction: transaction.direction,
    amountMinor: transaction.amountMinor,
    cashDeltaMinor: transaction.cashDeltaMinor,
    paymentMethodKey: transaction.paymentMethodKey,
    paymentMethodName:
      transaction.paymentMethod?.name ?? transaction.paymentMethodKey ?? null,
    businessDate: transaction.businessDate,
    occurredAt: transaction.occurredAt.toISOString(),
    actorName: transaction.actor?.name ?? null,
    orderId: transaction.order?.id ?? null,
    orderNumber: transaction.order?.orderNumber ?? null,
    invoiceNumber: transaction.invoice?.invoiceNumber ?? null,
    expenseId: transaction.expense?.id ?? null,
    expenseDescription: transaction.expense?.description ?? null,
    description: transaction.description,
    status: transaction.status,
    cashShiftId: transaction.cashShiftId
  };
}

type ShiftRecord = {
  id: string;
  businessDate: string;
  status: string;
  employeeUserId: string;
  openedAt: Date;
  closedAt: Date | null;
  expectedOpeningMinor: number;
  countedOpeningMinor: number | null;
  openingDifferenceMinor: number | null;
  expectedClosingMinor: number | null;
  countedClosingMinor: number | null;
  closingDifferenceMinor: number | null;
  note: string | null;
  employee: { name: string };
  receivedFrom: { name: string } | null;
};

type ShiftTransaction = {
  cashShiftId: string | null;
  type: string;
  direction: string;
  amountMinor: number;
  cashDeltaMinor: number;
  expenseId: string | null;
  paymentMethodKey: string | null;
  paymentMethod: { name: string; isCash: boolean } | null;
};

function summarizeShift(shift: ShiftRecord, transactions: ShiftTransaction[]): ShiftView {
  let salesMinor = 0;
  let cashSalesMinor = 0;
  let refundsMinor = 0;
  let expensesMinor = 0;
  let cashExpensesMinor = 0;
  let depositsMinor = 0;
  let withdrawalsMinor = 0;
  let netCashChangeMinor = 0;
  const methods: MethodTotals = new Map();

  for (const transaction of transactions) {
    netCashChangeMinor += transaction.cashDeltaMinor;
    const methodKey = transaction.paymentMethodKey ?? "OTHER";
    const methodName = transaction.paymentMethod?.name ?? methodKey;
    const methodIsCash = transaction.paymentMethod?.isCash ?? methodKey === "CASH";

    if (transaction.type === FINANCIAL_TX.SALE) {
      salesMinor += transaction.amountMinor;
      cashSalesMinor += Math.max(0, transaction.cashDeltaMinor);
      addMethod(methods, methodKey, methodName, methodIsCash, transaction.amountMinor);
    } else if (transaction.type === FINANCIAL_TX.REFUND) {
      refundsMinor += transaction.amountMinor;
      addMethod(methods, methodKey, methodName, methodIsCash, -transaction.amountMinor);
    } else if (transaction.type === FINANCIAL_TX.EXPENSE) {
      expensesMinor += transaction.amountMinor;
      cashExpensesMinor += Math.abs(Math.min(0, transaction.cashDeltaMinor));
    } else if (transaction.type === FINANCIAL_TX.CASH_DEPOSIT) {
      depositsMinor += transaction.amountMinor;
    } else if (transaction.type === FINANCIAL_TX.CASH_WITHDRAWAL) {
      withdrawalsMinor += transaction.amountMinor;
    } else if (
      transaction.type === FINANCIAL_TX.ADJUSTMENT &&
      transaction.expenseId &&
      transaction.direction === "IN"
    ) {
      expensesMinor -= transaction.amountMinor;
      cashExpensesMinor -= Math.max(0, transaction.cashDeltaMinor);
    }
  }

  return {
    id: shift.id,
    businessDate: shift.businessDate,
    status: shift.status,
    employeeUserId: shift.employeeUserId,
    employeeName: shift.employee.name,
    receivedFromName: shift.receivedFrom?.name ?? null,
    openedAt: shift.openedAt.toISOString(),
    closedAt: shift.closedAt?.toISOString() ?? null,
    expectedOpeningMinor: shift.expectedOpeningMinor,
    countedOpeningMinor: shift.countedOpeningMinor,
    openingDifferenceMinor: shift.openingDifferenceMinor,
    expectedClosingMinor: shift.expectedClosingMinor,
    countedClosingMinor: shift.countedClosingMinor,
    closingDifferenceMinor: shift.closingDifferenceMinor,
    note: shift.note,
    totals: {
      salesMinor,
      cashSalesMinor,
      refundsMinor,
      expensesMinor,
      cashExpensesMinor,
      depositsMinor,
      withdrawalsMinor,
      netCashChangeMinor,
      byMethod: methodList(methods, salesMinor - refundsMinor)
    }
  };
}

async function loadShiftViews(branchId: string, shifts: ShiftRecord[]): Promise<ShiftView[]> {
  if (shifts.length === 0) return [];
  const transactions = await db.financialTransaction.findMany({
    where: {
      branchId,
      cashShiftId: { in: shifts.map((shift) => shift.id) },
      status: "POSTED"
    },
    select: {
      cashShiftId: true,
      type: true,
      direction: true,
      amountMinor: true,
      cashDeltaMinor: true,
      expenseId: true,
      paymentMethodKey: true,
      paymentMethod: { select: { name: true, isCash: true } }
    }
  });
  const byShift = new Map<string, ShiftTransaction[]>();
  for (const transaction of transactions) {
    if (!transaction.cashShiftId) continue;
    const list = byShift.get(transaction.cashShiftId) ?? [];
    list.push(transaction);
    byShift.set(transaction.cashShiftId, list);
  }
  return shifts.map((shift) => summarizeShift(shift, byShift.get(shift.id) ?? []));
}

const shiftInclude = {
  employee: { select: { name: true } },
  receivedFrom: { select: { name: true } }
} as const;

function parseDateInput(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
}

// ───────────────────────────── وسائل الدفع والتصنيفات ─────────────────────────────

export async function listPaymentMethods(
  branchId: string,
  includeInactive = false
): Promise<FinanceMethodView[]> {
  const methods = await db.paymentMethod.findMany({
    where: { branchId, ...(includeInactive ? {} : { isActive: true }) },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
  });
  return methods.map(mapMethod);
}

export async function createPaymentMethod(
  branchId: string,
  actor: SessionUser,
  input: { key: string; name: string; kind?: string; isCash?: boolean; sortOrder?: number }
) {
  const key = input.key.trim().toUpperCase();
  if (!/^[A-Z0-9_]{2,40}$/.test(key)) {
    throw new AppError("مفتاح وسيلة الدفع يجب أن يكون بالإنجليزية (A-Z، 0-9، _)", 422, "BAD_KEY");
  }
  const name = input.name.trim();
  if (name.length < 2) throw new AppError("اسم وسيلة الدفع مطلوب", 422, "BAD_NAME");
  const kind = input.kind === "CASH" ? "CASH" : "ELECTRONIC";

  try {
    const method = await db.paymentMethod.create({
      data: {
        branchId,
        key,
        name,
        kind,
        isCash: input.isCash ?? kind === "CASH",
        sortOrder: input.sortOrder ?? 100
      }
    });
    await db.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "PaymentMethod",
        entityId: method.id,
        action: "PAYMENT_METHOD_CREATED",
        afterJson: JSON.stringify({ key, name, kind })
      }
    });
    return mapMethod(method);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      throw new AppError("توجد وسيلة دفع بنفس المفتاح", 409, "DUPLICATE_METHOD");
    }
    throw error;
  }
}

export async function updatePaymentMethod(
  branchId: string,
  id: string,
  actor: SessionUser,
  input: {
    name?: string;
    kind?: string;
    isCash?: boolean;
    isActive?: boolean;
    sortOrder?: number;
  }
) {
  return db.$transaction(async (tx) => {
    const existing = await tx.paymentMethod.findFirst({ where: { id, branchId } });
    if (!existing) throw new AppError("وسيلة الدفع غير موجودة", 404, "NOT_FOUND");
    const kind = input.kind === "CASH" ? "CASH" : input.kind === "ELECTRONIC" ? "ELECTRONIC" : existing.kind;
    const updated = await tx.paymentMethod.update({
      where: { id },
      data: {
        name: input.name?.trim() || existing.name,
        kind,
        isCash: input.isCash ?? (input.kind ? kind === "CASH" : existing.isCash),
        isActive: input.isActive ?? existing.isActive,
        sortOrder: input.sortOrder ?? existing.sortOrder
      }
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "PaymentMethod",
      entityId: id,
      action: "PAYMENT_METHOD_UPDATED",
      before: { name: existing.name, isCash: existing.isCash, isActive: existing.isActive },
      after: { name: updated.name, isCash: updated.isCash, isActive: updated.isActive }
    });
    return mapMethod(updated);
  });
}

export async function listExpenseCategories(
  branchId: string,
  includeInactive = false
): Promise<ExpenseCategoryView[]> {
  const categories = await db.expenseCategory.findMany({
    where: { branchId, ...(includeInactive ? {} : { isActive: true }) },
    orderBy: [{ group: "asc" }, { sortOrder: "asc" }, { name: "asc" }]
  });
  return categories.map(mapCategory);
}

export async function createExpenseCategory(
  branchId: string,
  actor: SessionUser,
  input: { key: string; name: string; group?: string; sortOrder?: number; parentId?: string | null }
) {
  const key = input.key.trim().toUpperCase();
  if (!/^[A-Z0-9_]{2,40}$/.test(key)) {
    throw new AppError("مفتاح التصنيف يجب أن يكون بالإنجليزية (A-Z، 0-9، _)", 422, "BAD_KEY");
  }
  const name = input.name.trim();
  if (name.length < 2) throw new AppError("اسم التصنيف مطلوب", 422, "BAD_NAME");
  const group = Object.values(EXPENSE_GROUP).includes(input.group as never)
    ? (input.group as string)
    : EXPENSE_GROUP.OPERATIONAL;

  if (input.parentId) {
    const parent = await db.expenseCategory.findFirst({
      where: { id: input.parentId, branchId }
    });
    if (!parent) throw new AppError("التصنيف الأب غير موجود", 404, "NOT_FOUND");
  }

  try {
    const category = await db.expenseCategory.create({
      data: {
        branchId,
        key,
        name,
        group,
        parentId: input.parentId ?? null,
        sortOrder: input.sortOrder ?? 100
      }
    });
    await db.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "ExpenseCategory",
        entityId: category.id,
        action: "EXPENSE_CATEGORY_CREATED",
        afterJson: JSON.stringify({ key, name, group })
      }
    });
    return mapCategory(category);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      throw new AppError("يوجد تصنيف بنفس المفتاح", 409, "DUPLICATE_CATEGORY");
    }
    throw error;
  }
}

export async function updateExpenseCategory(
  branchId: string,
  id: string,
  actor: SessionUser,
  input: { name?: string; group?: string; sortOrder?: number; isActive?: boolean }
) {
  return db.$transaction(async (tx) => {
    const existing = await tx.expenseCategory.findFirst({ where: { id, branchId } });
    if (!existing) throw new AppError("التصنيف غير موجود", 404, "NOT_FOUND");
    const updated = await tx.expenseCategory.update({
      where: { id },
      data: {
        name: input.name?.trim() || existing.name,
        group:
          input.group && Object.values(EXPENSE_GROUP).includes(input.group as never)
            ? input.group
            : existing.group,
        sortOrder: input.sortOrder ?? existing.sortOrder,
        isActive: input.isActive ?? existing.isActive
      }
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "ExpenseCategory",
      entityId: id,
      action: "EXPENSE_CATEGORY_UPDATED",
      before: { name: existing.name, group: existing.group, isActive: existing.isActive },
      after: { name: updated.name, group: updated.group, isActive: updated.isActive }
    });
    return mapCategory(updated);
  });
}

// ───────────────────────────── الصندوق والورديات ─────────────────────────────

export async function getFinanceSnapshot(branchId: string): Promise<FinanceSnapshot> {
  const settings = await getFinanceSettings(branchId);
  const businessDate = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);

  const [register, openShiftRecord, lastClosedRecord, methods, expectedCashMinor] =
    await Promise.all([
      db.cashRegister.findUnique({ where: { branchId } }),
      db.cashShift.findFirst({
        where: { branchId, status: "OPEN" },
        include: shiftInclude,
        orderBy: { openedAt: "desc" }
      }),
      db.cashShift.findFirst({
        where: { branchId, status: "CLOSED" },
        include: shiftInclude,
        orderBy: { closedAt: "desc" }
      }),
      listPaymentMethods(branchId),
      db.$transaction((tx) => getExpectedCash(tx, branchId))
    ]);

  const shiftViews = await loadShiftViews(
    branchId,
    [openShiftRecord, lastClosedRecord].filter(Boolean) as ShiftRecord[]
  );
  const openShift = openShiftRecord
    ? shiftViews.find((shift) => shift.id === openShiftRecord.id) ?? null
    : null;
  const lastClosedShift = lastClosedRecord
    ? shiftViews.find((shift) => shift.id === lastClosedRecord.id) ?? null
    : null;

  return {
    businessDate,
    settings,
    register: register
      ? {
          id: register.id,
          name: register.name,
          openingBalanceMinor: register.openingBalanceMinor,
          openedAt: register.openedAt.toISOString()
        }
      : null,
    expectedCashMinor,
    openShift,
    lastClosedShift,
    methods
  };
}

export async function openRegister(
  branchId: string,
  actor: SessionUser,
  input: { openingBalanceMinor: number; name?: string }
) {
  if (!Number.isInteger(input.openingBalanceMinor) || input.openingBalanceMinor < 0) {
    throw new AppError("رصيد الافتتاح يجب أن يكون مبلغاً صحيحاً غير سالب", 422, "BAD_AMOUNT");
  }
  return db.$transaction(async (tx) => {
    const existing = await tx.cashRegister.findUnique({ where: { branchId } });
    if (existing) {
      const [txCount, shiftCount] = await Promise.all([
        tx.financialTransaction.count({ where: { branchId } }),
        tx.cashShift.count({ where: { branchId } })
      ]);
      if (txCount > 0 || shiftCount > 0) {
        throw new AppError(
          "الصندوق مستخدم بالفعل — لا يمكن تغيير رصيد الافتتاح. استخدم تسوية مالية.",
          409,
          "REGISTER_IN_USE"
        );
      }
      const updated = await tx.cashRegister.update({
        where: { id: existing.id },
        data: {
          openingBalanceMinor: input.openingBalanceMinor,
          name: input.name?.trim() || existing.name
        }
      });
      await writeAudit(tx, {
        actorUserId: actor.id,
        entityType: "CashRegister",
        entityId: updated.id,
        action: "CASH_REGISTER_OPENED",
        before: { openingBalanceMinor: existing.openingBalanceMinor },
        after: { openingBalanceMinor: updated.openingBalanceMinor }
      });
      return updated;
    }
    const created = await tx.cashRegister.create({
      data: {
        branchId,
        name: input.name?.trim() || "الصندوق المركزي",
        openingBalanceMinor: input.openingBalanceMinor
      }
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "CashRegister",
      entityId: created.id,
      action: "CASH_REGISTER_OPENED",
      after: { openingBalanceMinor: created.openingBalanceMinor }
    });
    return created;
  });
}

function countedValue(value: number | null | undefined, label: string): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 0) {
    throw new AppError(`${label} يجب أن يكون مبلغاً صحيحاً غير سالب`, 422, "BAD_COUNT");
  }
  return value;
}

export async function openShift(
  branchId: string,
  actor: SessionUser,
  input: { countedOpeningMinor?: number | null; receivedFromUserId?: string | null; note?: string }
) {
  const settings = await getFinanceSettings(branchId);
  const businessDate = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);
  const countedOpening = countedValue(input.countedOpeningMinor, "المبلغ المعدود");

  const shift = await db.$transaction(
    async (tx) => {
      const register = await tx.cashRegister.findUnique({ where: { branchId } });
      if (!register) {
        throw new AppError("افتح الصندوق وسجّل رصيد الافتتاح أولاً", 409, "REGISTER_NOT_OPEN");
      }
      const existing = await getOpenShift(tx, branchId);
      if (existing) {
        throw new AppError(
          "يوجد موظف مسؤول عن الصندوق حالياً — سلّم الصندوق أولاً",
          409,
          "SHIFT_ALREADY_OPEN"
        );
      }
      const previous = await tx.cashShift.findFirst({
        where: { branchId },
        orderBy: { openedAt: "desc" }
      });
      const expectedOpeningMinor = await getExpectedCash(tx, branchId);
      const created = await tx.cashShift.create({
        data: {
          branchId,
          businessDate,
          status: "OPEN",
          employeeUserId: actor.id,
          receivedFromUserId: input.receivedFromUserId ?? previous?.employeeUserId ?? null,
          openedByUserId: actor.id,
          expectedOpeningMinor,
          countedOpeningMinor: countedOpening,
          openingDifferenceMinor: computeDifference(countedOpening, expectedOpeningMinor),
          note: input.note?.trim() || null
        },
        include: shiftInclude
      });
      await writeAudit(tx, {
        actorUserId: actor.id,
        entityType: "CashShift",
        entityId: created.id,
        action: "CASH_SHIFT_OPENED",
        after: {
          businessDate,
          expectedOpeningMinor,
          countedOpeningMinor: countedOpening,
          employee: actor.name
        }
      });
      return created;
    },
    { isolationLevel: "Serializable" }
  );

  const [view] = await loadShiftViews(branchId, [shift]);
  return view;
}

export async function handoverShift(
  branchId: string,
  actor: SessionUser,
  input: {
    countedClosingMinor?: number | null;
    countedOpeningMinor?: number | null;
    note?: string;
    openingNote?: string;
  }
) {
  const settings = await getFinanceSettings(branchId);
  const businessDate = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);
  const countedClosing = countedValue(input.countedClosingMinor, "المبلغ المعدود عند التسليم");
  const countedOpening = countedValue(input.countedOpeningMinor, "المبلغ المعدود عند الاستلام");

  const result = await db.$transaction(
    async (tx) => {
      const current = await getOpenShift(tx, branchId);
      if (!current) throw new AppError("لا توجد وردية مفتوحة لتسليمها", 409, "NO_OPEN_SHIFT");
      if (current.employeeUserId === actor.id) {
        throw new AppError("أنت المسؤول الحالي عن الصندوق بالفعل", 409, "ALREADY_RESPONSIBLE");
      }

      const expectedClosingMinor = await getExpectedCash(tx, branchId);
      const now = new Date();
      const closed = await tx.cashShift.update({
        where: { id: current.id },
        data: {
          status: "CLOSED",
          closedAt: now,
          closedByUserId: actor.id,
          expectedClosingMinor,
          countedClosingMinor: countedClosing,
          closingDifferenceMinor: computeDifference(countedClosing, expectedClosingMinor),
          note: input.note?.trim() || current.note
        },
        include: shiftInclude
      });

      const newShift = await tx.cashShift.create({
        data: {
          branchId,
          businessDate,
          status: "OPEN",
          employeeUserId: actor.id,
          receivedFromUserId: current.employeeUserId,
          openedByUserId: actor.id,
          expectedOpeningMinor: expectedClosingMinor,
          countedOpeningMinor: countedOpening ?? countedClosing,
          openingDifferenceMinor: computeDifference(
            countedOpening ?? countedClosing,
            expectedClosingMinor
          ),
          note: input.openingNote?.trim() || null
        },
        include: shiftInclude
      });

      await writeAudit(tx, {
        actorUserId: actor.id,
        entityType: "CashShift",
        entityId: current.id,
        action: "CASH_SHIFT_HANDED_OVER",
        after: {
          expectedClosingMinor,
          countedClosingMinor: countedClosing,
          handedTo: actor.name
        }
      });
      await writeAudit(tx, {
        actorUserId: actor.id,
        entityType: "CashShift",
        entityId: newShift.id,
        action: "CASH_SHIFT_OPENED",
        after: {
          expectedOpeningMinor: expectedClosingMinor,
          receivedFromUserId: current.employeeUserId,
          employee: actor.name
        }
      });

      return { closed, newShift };
    },
    { isolationLevel: "Serializable" }
  );

  const views = await loadShiftViews(branchId, [result.closed, result.newShift]);
  return {
    closedShift: views.find((shift) => shift.id === result.closed.id) ?? null,
    newShift: views.find((shift) => shift.id === result.newShift.id) ?? null
  };
}

export async function closeShift(
  branchId: string,
  actor: SessionUser,
  input: { countedClosingMinor?: number | null; note?: string }
) {
  const countedClosing = countedValue(input.countedClosingMinor, "المبلغ المعدود عند التسليم");

  const closed = await db.$transaction(
    async (tx) => {
      const current = await getOpenShift(tx, branchId);
      if (!current) throw new AppError("لا توجد وردية مفتوحة", 409, "NO_OPEN_SHIFT");
      const expectedClosingMinor = await getExpectedCash(tx, branchId);
      const updated = await tx.cashShift.update({
        where: { id: current.id },
        data: {
          status: "CLOSED",
          closedAt: new Date(),
          closedByUserId: actor.id,
          expectedClosingMinor,
          countedClosingMinor: countedClosing,
          closingDifferenceMinor: computeDifference(countedClosing, expectedClosingMinor),
          note: input.note?.trim() || current.note
        },
        include: shiftInclude
      });
      await writeAudit(tx, {
        actorUserId: actor.id,
        entityType: "CashShift",
        entityId: updated.id,
        action: "CASH_SHIFT_CLOSED",
        after: {
          expectedClosingMinor,
          countedClosingMinor: countedClosing,
          differenceMinor: updated.closingDifferenceMinor
        }
      });
      return updated;
    },
    { isolationLevel: "Serializable" }
  );

  const [view] = await loadShiftViews(branchId, [closed]);
  return view;
}

export async function recordCashMovement(
  branchId: string,
  actor: SessionUser,
  input: { type: "CASH_DEPOSIT" | "CASH_WITHDRAWAL"; amountMinor: number; note?: string; idempotencyKey?: string }
) {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new AppError("المبلغ يجب أن يكون أكبر من صفر", 422, "BAD_AMOUNT");
  }
  const settings = await getFinanceSettings(branchId);
  const businessDate = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);

  return db.$transaction(async (tx) => {
    await assertBusinessDayWritable(tx, branchId, businessDate, actor);
    const expectedBefore = await getExpectedCash(tx, branchId);
    if (input.type === "CASH_WITHDRAWAL" && input.amountMinor > expectedBefore) {
      throw new AppError(
        "المبلغ المطلوب سحبه أكبر من الرصيد النقدي المتوقع في الصندوق",
        409,
        "INSUFFICIENT_CASH"
      );
    }
    const method = await resolvePaymentMethod(tx, branchId, "CASH");
    const shift = await getOpenShift(tx, branchId);
    const transaction = await createFinancialTransaction(tx, {
      branchId,
      type: input.type,
      direction: input.type === "CASH_DEPOSIT" ? "IN" : "OUT",
      amountMinor: input.amountMinor,
      paymentMethod: method,
      businessDate,
      actorUserId: actor.id,
      cashShiftId: shift?.id ?? null,
      description: input.note?.trim() || (input.type === "CASH_DEPOSIT" ? "إيداع نقدي" : "سحب نقدي"),
      idempotencyKey: input.idempotencyKey ?? null
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "FinancialTransaction",
      entityId: transaction.id,
      action: input.type,
      after: { amountMinor: input.amountMinor, businessDate }
    });
    return {
      transaction: mapTransaction({
        ...transaction,
        actor: { name: actor.name },
        paymentMethod: { name: method.name },
        order: null,
        invoice: null,
        expense: null
      }),
      expectedCashMinor: expectedBefore + transaction.cashDeltaMinor
    };
  });
}

export async function listShifts(
  branchId: string,
  filters: { from?: string; to?: string; employeeUserId?: string; status?: string; limit?: number } = {}
) {
  const shifts = await db.cashShift.findMany({
    where: {
      branchId,
      ...(filters.from || filters.to
        ? {
            businessDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {})
            }
          }
        : {}),
      ...(filters.employeeUserId ? { employeeUserId: filters.employeeUserId } : {}),
      ...(filters.status ? { status: filters.status } : {})
    },
    include: shiftInclude,
    orderBy: [{ openedAt: "desc" }],
    take: Math.min(filters.limit ?? 100, 300)
  });
  return loadShiftViews(branchId, shifts);
}

// ───────────────────────────── المصروفات ─────────────────────────────

function expenseBusinessDate(
  value: string | undefined,
  settings: { businessDayStartHour: number; timeZone: string }
): { businessDate: string; expenseDate: Date } {
  if (!value) {
    const now = new Date();
    return {
      businessDate: toBusinessDate(now, settings.businessDayStartHour, settings.timeZone),
      expenseDate: now
    };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { businessDate: value, expenseDate: new Date(`${value}T12:00:00.000Z`) };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError("تاريخ المصروف غير صالح", 422, "BAD_DATE");
  }
  return {
    businessDate: toBusinessDate(parsed, settings.businessDayStartHour, settings.timeZone),
    expenseDate: parsed
  };
}

export async function createExpense(
  branchId: string,
  actor: SessionUser,
  input: {
    description: string;
    categoryId: string;
    amountMinor: number;
    expenseDate?: string;
    vendor?: string | null;
    paymentMethodKey?: string;
    notes?: string | null;
    receiptUploadId?: string | null;
    idempotencyKey?: string | null;
  }
) {
  const description = input.description.trim();
  if (description.length < 2) throw new AppError("وصف المصروف مطلوب", 422, "BAD_DESCRIPTION");
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new AppError("مبلغ المصروف يجب أن يكون أكبر من صفر", 422, "BAD_AMOUNT");
  }
  const settings = await getFinanceSettings(branchId);
  const { businessDate, expenseDate } = expenseBusinessDate(input.expenseDate, settings);

  return db.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const existing = await tx.expense.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: expenseInclude
      });
      if (existing) return mapExpense(existing);
    }

    const category = await tx.expenseCategory.findFirst({
      where: { id: input.categoryId, branchId, isActive: true }
    });
    if (!category) throw new AppError("تصنيف المصروف غير موجود", 404, "CATEGORY_NOT_FOUND");

    if (input.receiptUploadId) {
      const upload = await tx.uploadedImage.findUnique({ where: { id: input.receiptUploadId } });
      if (!upload) throw new AppError("مرفق الفاتورة غير موجود", 404, "RECEIPT_NOT_FOUND");
    }

    await assertBusinessDayWritable(tx, branchId, businessDate, actor);
    const method = await resolvePaymentMethod(
      tx,
      branchId,
      input.paymentMethodKey ?? "CASH"
    );
    const shift = await getOpenShift(tx, branchId);
    const autoApprove =
      settings.expenseAutoApprove || actor.permissions.includes(PERMISSIONS.FINANCE_EXPENSE_APPROVE);
    const now = new Date();

    const expense = await tx.expense.create({
      data: {
        branchId,
        categoryId: category.id,
        description,
        amountMinor: input.amountMinor,
        expenseDate,
        businessDate,
        actorUserId: actor.id,
        vendor: input.vendor?.trim() || null,
        paymentMethodId: method.id,
        paymentMethodKey: method.key,
        notes: input.notes?.trim() || null,
        receiptUploadId: input.receiptUploadId ?? null,
        status: autoApprove ? "APPROVED" : "PENDING",
        approvedByUserId: autoApprove ? actor.id : null,
        approvedAt: autoApprove ? now : null,
        cashShiftId: shift?.id ?? null,
        idempotencyKey: input.idempotencyKey ?? null
      },
      include: expenseInclude
    });

    if (autoApprove) {
      await createFinancialTransaction(tx, {
        branchId,
        type: FINANCIAL_TX.EXPENSE,
        direction: "OUT",
        amountMinor: expense.amountMinor,
        paymentMethod: method,
        businessDate,
        actorUserId: actor.id,
        cashShiftId: shift?.id ?? null,
        expenseId: expense.id,
        description: `${category.name} — ${description}`,
        idempotencyKey: `expense:tx:${expense.id}`
      });
    }

    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "Expense",
      entityId: expense.id,
      action: autoApprove ? "EXPENSE_CREATED_APPROVED" : "EXPENSE_CREATED_PENDING",
      after: {
        amountMinor: expense.amountMinor,
        category: category.name,
        paymentMethod: method.key,
        businessDate
      }
    });

    return mapExpense(expense);
  });
}

const expenseInclude = {
  category: { select: { name: true, group: true } },
  actor: { select: { name: true } },
  paymentMethod: { select: { name: true, isCash: true } },
  approvedBy: { select: { name: true } },
  cancelledBy: { select: { name: true } }
} as const;

export async function updateExpense(
  branchId: string,
  id: string,
  actor: SessionUser,
  input: {
    description?: string;
    categoryId?: string;
    amountMinor?: number;
    expenseDate?: string;
    vendor?: string | null;
    paymentMethodKey?: string;
    notes?: string | null;
    receiptUploadId?: string | null;
  }
) {
  const settings = await getFinanceSettings(branchId);
  return db.$transaction(async (tx) => {
    const existing = await tx.expense.findFirst({
      where: { id, branchId },
      include: expenseInclude
    });
    if (!existing) throw new AppError("المصروف غير موجود", 404, "NOT_FOUND");
    if (existing.status !== "PENDING") {
      throw new AppError(
        "لا يمكن تعديل مصروف معتمد — ألغِه وسجّل مصروفاً بديلاً",
        409,
        "EXPENSE_LOCKED"
      );
    }

    const category = input.categoryId
      ? await tx.expenseCategory.findFirst({
          where: { id: input.categoryId, branchId, isActive: true }
        })
      : null;
    if (input.categoryId && !category) {
      throw new AppError("تصنيف المصروف غير موجود", 404, "CATEGORY_NOT_FOUND");
    }

    const amountMinor = input.amountMinor ?? existing.amountMinor;
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      throw new AppError("مبلغ المصروف يجب أن يكون أكبر من صفر", 422, "BAD_AMOUNT");
    }

    const dateInfo = input.expenseDate
      ? expenseBusinessDate(input.expenseDate, settings)
      : { businessDate: existing.businessDate, expenseDate: existing.expenseDate };

    await assertBusinessDayWritable(tx, branchId, dateInfo.businessDate, actor);

    let methodId = existing.paymentMethodId;
    let methodKey = existing.paymentMethodKey;
    if (input.paymentMethodKey) {
      const method = await resolvePaymentMethod(tx, branchId, input.paymentMethodKey);
      methodId = method.id;
      methodKey = method.key;
    }

    const updated = await tx.expense.update({
      where: { id },
      data: {
        description: input.description?.trim() || existing.description,
        categoryId: category?.id ?? existing.categoryId,
        amountMinor,
        expenseDate: dateInfo.expenseDate,
        businessDate: dateInfo.businessDate,
        vendor: input.vendor === undefined ? existing.vendor : input.vendor?.trim() || null,
        paymentMethodId: methodId,
        paymentMethodKey: methodKey,
        notes: input.notes === undefined ? existing.notes : input.notes?.trim() || null,
        receiptUploadId:
          input.receiptUploadId === undefined
            ? existing.receiptUploadId
            : input.receiptUploadId
      },
      include: expenseInclude
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "Expense",
      entityId: id,
      action: "EXPENSE_UPDATED",
      before: {
        description: existing.description,
        amountMinor: existing.amountMinor,
        category: existing.category.name,
        businessDate: existing.businessDate
      },
      after: {
        description: updated.description,
        amountMinor: updated.amountMinor,
        category: updated.category.name,
        businessDate: updated.businessDate
      }
    });

    return mapExpense(updated);
  });
}

export async function approveExpense(branchId: string, id: string, actor: SessionUser) {
  return db.$transaction(async (tx) => {
    const expense = await tx.expense.findFirst({
      where: { id, branchId },
      include: expenseInclude
    });
    if (!expense) throw new AppError("المصروف غير موجود", 404, "NOT_FOUND");
    if (expense.status !== "PENDING") {
      throw new AppError("لا يمكن اعتماد هذا المصروف في حالته الحالية", 409, "INVALID_STATE");
    }
    await assertBusinessDayWritable(tx, branchId, expense.businessDate, actor);
    const method = await resolvePaymentMethod(
      tx,
      branchId,
      expense.paymentMethodKey ?? "CASH"
    );
    const shift = await getOpenShift(tx, branchId);
    const updated = await tx.expense.update({
      where: { id },
      data: {
        status: "APPROVED",
        approvedByUserId: actor.id,
        approvedAt: new Date(),
        cashShiftId: shift?.id ?? expense.cashShiftId
      },
      include: expenseInclude
    });
    await createFinancialTransaction(tx, {
      branchId,
      type: FINANCIAL_TX.EXPENSE,
      direction: "OUT",
      amountMinor: expense.amountMinor,
      paymentMethod: method,
      businessDate: expense.businessDate,
      actorUserId: expense.actorUserId,
      cashShiftId: shift?.id ?? null,
      expenseId: expense.id,
      description: `${expense.category.name} — ${expense.description}`,
      idempotencyKey: `expense:tx:${expense.id}`
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "Expense",
      entityId: id,
      action: "EXPENSE_APPROVED",
      before: { status: expense.status },
      after: { status: "APPROVED" }
    });
    return mapExpense(updated);
  });
}

export async function rejectExpense(
  branchId: string,
  id: string,
  actor: SessionUser,
  reason?: string
) {
  return db.$transaction(async (tx) => {
    const expense = await tx.expense.findFirst({
      where: { id, branchId },
      include: expenseInclude
    });
    if (!expense) throw new AppError("المصروف غير موجود", 404, "NOT_FOUND");
    if (expense.status !== "PENDING") {
      throw new AppError("لا يمكن رفض هذا المصروف في حالته الحالية", 409, "INVALID_STATE");
    }
    const updated = await tx.expense.update({
      where: { id },
      data: {
        status: "REJECTED",
        cancelledByUserId: actor.id,
        cancelledAt: new Date(),
        cancelReason: reason?.trim() || null
      },
      include: expenseInclude
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "Expense",
      entityId: id,
      action: "EXPENSE_REJECTED",
      before: { status: expense.status },
      after: { status: "REJECTED", reason: reason ?? null }
    });
    return mapExpense(updated);
  });
}

export async function cancelExpense(
  branchId: string,
  id: string,
  actor: SessionUser,
  reason?: string
) {
  const settings = await getFinanceSettings(branchId);
  const businessDate = toBusinessDate(
    new Date(),
    settings.businessDayStartHour,
    settings.timeZone
  );
  return db.$transaction(async (tx) => {
    const expense = await tx.expense.findFirst({
      where: { id, branchId },
      include: expenseInclude
    });
    if (!expense) throw new AppError("المصروف غير موجود", 404, "NOT_FOUND");
    if (expense.status !== "APPROVED") {
      throw new AppError("لا يمكن إلغاء هذا المصروف في حالته الحالية", 409, "INVALID_STATE");
    }
    await assertBusinessDayWritable(tx, branchId, businessDate, actor);
    const original = await tx.financialTransaction.findFirst({
      where: { expenseId: expense.id, type: FINANCIAL_TX.EXPENSE, status: "POSTED" }
    });
    const method = await resolvePaymentMethod(
      tx,
      branchId,
      expense.paymentMethodKey ?? "CASH"
    );
    const shift = await getOpenShift(tx, branchId);
    const updated = await tx.expense.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelledByUserId: actor.id,
        cancelledAt: new Date(),
        cancelReason: reason?.trim() || null
      },
      include: expenseInclude
    });
    await createFinancialTransaction(tx, {
      branchId,
      type: FINANCIAL_TX.ADJUSTMENT,
      direction: "IN",
      amountMinor: expense.amountMinor,
      paymentMethod: method,
      businessDate,
      actorUserId: actor.id,
      cashShiftId: shift?.id ?? null,
      expenseId: expense.id,
      description: `إلغاء مصروف: ${expense.description}`,
      idempotencyKey: `expense:cancel:${expense.id}`,
      reversalOfId: original?.id ?? null
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "Expense",
      entityId: id,
      action: "EXPENSE_CANCELLED",
      before: { status: expense.status, amountMinor: expense.amountMinor },
      after: { status: "CANCELLED", reason: reason ?? null }
    });
    return mapExpense(updated);
  });
}

export async function listExpenses(
  branchId: string,
  filters: {
    from?: string;
    to?: string;
    categoryId?: string;
    paymentMethodKey?: string;
    actorUserId?: string;
    status?: string;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}
): Promise<ExpenseListResult> {
  const where = {
    branchId,
    ...(filters.from || filters.to
      ? {
          businessDate: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {})
          }
        }
      : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.paymentMethodKey ? { paymentMethodKey: filters.paymentMethodKey } : {}),
    ...(filters.actorUserId ? { actorUserId: filters.actorUserId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search
      ? {
          OR: [
            { description: { contains: filters.search, mode: "insensitive" as const } },
            { vendor: { contains: filters.search, mode: "insensitive" as const } },
            { notes: { contains: filters.search, mode: "insensitive" as const } }
          ]
        }
      : {})
  };

  const [expenses, total, aggregate] = await Promise.all([
    db.expense.findMany({
      where,
      include: expenseInclude,
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      take: Math.min(filters.limit ?? 100, 300),
      skip: filters.offset ?? 0
    }),
    db.expense.count({ where }),
    db.expense.aggregate({
      where: { ...where, status: "APPROVED" },
      _sum: { amountMinor: true }
    })
  ]);

  return {
    items: expenses.map(mapExpense),
    total,
    totalMinor: aggregate._sum.amountMinor ?? 0
  };
}

// ───────────────────────────── الحركات والتقارير ─────────────────────────────

export async function listTransactions(
  branchId: string,
  filters: {
    from?: string;
    to?: string;
    type?: string;
    paymentMethodKey?: string;
    actorUserId?: string;
    status?: string;
    orderId?: string;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}
): Promise<TransactionListResult> {
  const where = {
    branchId,
    ...(filters.from || filters.to
      ? {
          businessDate: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {})
          }
        }
      : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.paymentMethodKey ? { paymentMethodKey: filters.paymentMethodKey } : {}),
    ...(filters.actorUserId ? { actorUserId: filters.actorUserId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.orderId ? { orderId: filters.orderId } : {}),
    ...(filters.search
      ? {
          OR: [
            { reference: { contains: filters.search, mode: "insensitive" as const } },
            { description: { contains: filters.search, mode: "insensitive" as const } }
          ]
        }
      : {})
  };

  const [transactions, total, directionTotals, cashAggregate] = await Promise.all([
    db.financialTransaction.findMany({
      where,
      include: {
        actor: { select: { name: true } },
        paymentMethod: { select: { name: true } },
        order: { select: { id: true, orderNumber: true } },
        invoice: { select: { invoiceNumber: true } },
        expense: { select: { id: true, description: true } }
      },
      orderBy: [{ occurredAt: "desc" }],
      take: Math.min(filters.limit ?? 100, 300),
      skip: filters.offset ?? 0
    }),
    db.financialTransaction.count({ where }),
    db.financialTransaction.groupBy({
      by: ["direction"],
      where: { ...where, status: "POSTED" },
      _sum: { amountMinor: true }
    }),
    db.financialTransaction.aggregate({
      where: { ...where, status: "POSTED" },
      _sum: { cashDeltaMinor: true }
    })
  ]);

  const inMinor =
    directionTotals.find((row) => row.direction === "IN")?._sum.amountMinor ?? 0;
  const outMinor =
    directionTotals.find((row) => row.direction === "OUT")?._sum.amountMinor ?? 0;

  return {
    items: transactions.map(mapTransaction),
    total,
    totals: {
      inMinor,
      outMinor,
      cashDeltaMinor: cashAggregate._sum.cashDeltaMinor ?? 0
    }
  };
}

type DailyTx = {
  type: string;
  direction: string;
  amountMinor: number;
  cashDeltaMinor: number;
  paymentMethodKey: string | null;
  paymentMethod: { name: string; isCash: boolean } | null;
  orderId: string | null;
  order: { channel: string } | null;
  expenseId: string | null;
  expense: { category: { name: string; group: string } } | null;
};

export async function getDailySummary(
  branchId: string,
  requestedBusinessDate?: string
): Promise<DailySummary> {
  const settings = await getFinanceSettings(branchId);
  const today = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);
  const businessDate = parseDateInput(requestedBusinessDate, today);
  const range = businessDayRange(businessDate, settings.businessDayStartHour, settings.timeZone);

  const [transactions, shifts, lastClosedRecord, register, expectedCashMinor, ordersCount, unpaidOrdersCount] =
    await Promise.all([
      db.financialTransaction.findMany({
        where: { branchId, businessDate, status: "POSTED" },
        include: {
          paymentMethod: { select: { name: true, isCash: true } },
          order: { select: { channel: true } },
          expense: { select: { category: { select: { name: true, group: true } } } }
        }
      }),
      db.cashShift.findMany({
        where: { branchId, businessDate },
        include: shiftInclude,
        orderBy: { openedAt: "asc" }
      }),
      db.cashShift.findFirst({
        where: { branchId, status: "CLOSED" },
        include: shiftInclude,
        orderBy: { closedAt: "desc" }
      }),
      db.cashRegister.findUnique({ where: { branchId } }),
      db.$transaction((tx) => getExpectedCash(tx, branchId)),
      db.order.count({
        where: {
          branchId,
          createdAt: { gte: range.start, lt: range.end },
          status: { not: "CANCELLED" }
        }
      }),
      db.order.count({
        where: {
          branchId,
          createdAt: { gte: range.start, lt: range.end },
          status: { not: "CANCELLED" },
          paymentStatus: { not: "PAID" }
        }
      })
    ]);

  let salesMinor = 0;
  let refundsMinor = 0;
  let cashSalesMinor = 0;
  let expensesMinor = 0;
  let cashExpensesMinor = 0;
  let cashDepositsMinor = 0;
  let cashWithdrawalsMinor = 0;
  const methods: MethodTotals = new Map();
  const refundMethods: MethodTotals = new Map();
  const expenseMethods: MethodTotals = new Map();
  const expenseGroups = new Map<string, { name: string; amountMinor: number }>();
  const paidOrders = new Set<string>();

  for (const transaction of transactions as DailyTx[]) {
    const methodKey = transaction.paymentMethodKey ?? "OTHER";
    const methodName = transaction.paymentMethod?.name ?? methodKey;
    const methodIsCash = transaction.paymentMethod?.isCash ?? methodKey === "CASH";

    if (transaction.type === FINANCIAL_TX.SALE) {
      salesMinor += transaction.amountMinor;
      cashSalesMinor += Math.max(0, transaction.cashDeltaMinor);
      if (transaction.orderId) paidOrders.add(transaction.orderId);
      addMethod(methods, methodKey, methodName, methodIsCash, transaction.amountMinor);
    } else if (transaction.type === FINANCIAL_TX.REFUND) {
      refundsMinor += transaction.amountMinor;
      addMethod(methods, methodKey, methodName, methodIsCash, -transaction.amountMinor);
      addMethod(refundMethods, methodKey, methodName, methodIsCash, transaction.amountMinor);
    } else if (transaction.type === FINANCIAL_TX.EXPENSE) {
      expensesMinor += transaction.amountMinor;
      cashExpensesMinor += Math.abs(Math.min(0, transaction.cashDeltaMinor));
      addMethod(expenseMethods, methodKey, methodName, methodIsCash, transaction.amountMinor);
      const groupKey = transaction.expense?.category.group ?? "OPERATIONAL";
      const groupName = EXPENSE_GROUP_LABEL[groupKey] ?? groupKey;
      const group = expenseGroups.get(groupKey) ?? { name: groupName, amountMinor: 0 };
      group.amountMinor += transaction.amountMinor;
      expenseGroups.set(groupKey, group);
    } else if (
      transaction.type === FINANCIAL_TX.ADJUSTMENT &&
      transaction.expenseId &&
      transaction.direction === "IN"
    ) {
      expensesMinor -= transaction.amountMinor;
      cashExpensesMinor -= Math.max(0, transaction.cashDeltaMinor);
      addMethod(expenseMethods, methodKey, methodName, methodIsCash, -transaction.amountMinor);
      const groupKey = transaction.expense?.category.group ?? "OPERATIONAL";
      const groupName = EXPENSE_GROUP_LABEL[groupKey] ?? groupKey;
      const group = expenseGroups.get(groupKey) ?? { name: groupName, amountMinor: 0 };
      group.amountMinor -= transaction.amountMinor;
      expenseGroups.set(groupKey, group);
    } else if (transaction.type === FINANCIAL_TX.CASH_DEPOSIT) {
      cashDepositsMinor += transaction.amountMinor;
    } else if (transaction.type === FINANCIAL_TX.CASH_WITHDRAWAL) {
      cashWithdrawalsMinor += transaction.amountMinor;
    }
  }

  const shiftViews = await loadShiftViews(branchId, shifts);
  const lastClosedViews = lastClosedRecord
    ? await loadShiftViews(branchId, [lastClosedRecord])
    : [];

  const netSalesMinor = salesMinor - refundsMinor;
  const differences = shiftViews
    .filter(
      (shift) =>
        shift.closingDifferenceMinor !== null && shift.closingDifferenceMinor !== 0
    )
    .map((shift) => ({
      shiftId: shift.id,
      employeeName: shift.employeeName,
      expectedMinor: shift.expectedClosingMinor ?? 0,
      countedMinor: shift.countedClosingMinor ?? 0,
      differenceMinor: shift.closingDifferenceMinor ?? 0,
      closedAt: shift.closedAt ?? shift.openedAt
    }));

  return {
    businessDate,
    from: range.start.toISOString(),
    to: range.end.toISOString(),
    salesMinor,
    refundsMinor,
    netSalesMinor,
    cashSalesMinor,
    expensesMinor,
    cashExpensesMinor,
    electronicExpensesMinor: expensesMinor - cashExpensesMinor,
    netCollectionsMinor: netSalesMinor - expensesMinor,
    cashDepositsMinor,
    cashWithdrawalsMinor,
    expectedCashMinor,
    openingBalanceMinor: register?.openingBalanceMinor ?? 0,
    ordersCount,
    paidOrdersCount: paidOrders.size,
    unpaidOrdersCount,
    averageInvoiceMinor: paidOrders.size > 0 ? Math.round(salesMinor / paidOrders.size) : 0,
    methodBreakdown: methodList(methods, netSalesMinor),
    refundsByMethod: methodList(refundMethods, refundsMinor),
    expensesByMethod: methodList(expenseMethods, expensesMinor),
    expensesByGroup: groupList(expenseGroups, expensesMinor),
    shifts: shiftViews,
    lastShift: shiftViews.length > 0 ? shiftViews[shiftViews.length - 1] : null,
    lastClosedShift: lastClosedViews[0] ?? null,
    differences
  };
}

type ReportTx = DailyTx & {
  actorUserId: string | null;
  actor: { id: string; name: string } | null;
};

async function buildReport(branchId: string, from: string, to: string) {
  const transactions = await db.financialTransaction.findMany({
    where: {
      branchId,
      businessDate: { gte: from, lte: to },
      status: "POSTED"
    },
    include: {
      paymentMethod: { select: { name: true, isCash: true } },
      order: { select: { channel: true } },
      expense: { select: { category: { select: { name: true, group: true } } } },
      actor: { select: { id: true, name: true } }
    }
  });

  let salesMinor = 0;
  let refundsMinor = 0;
  let expensesMinor = 0;
  const methods: MethodTotals = new Map();
  const channels = new Map<string, { name: string; amountMinor: number }>();
  const expenseGroups = new Map<string, { name: string; amountMinor: number }>();
  const expenseCategories = new Map<string, { name: string; group: string; amountMinor: number }>();
  const expenseMethods: MethodTotals = new Map();
  const expenseEmployees = new Map<string, { name: string; amountMinor: number }>();
  const paidOrders = new Set<string>();

  for (const transaction of transactions as ReportTx[]) {
    const methodKey = transaction.paymentMethodKey ?? "OTHER";
    const methodName = transaction.paymentMethod?.name ?? methodKey;
    const methodIsCash = transaction.paymentMethod?.isCash ?? methodKey === "CASH";

    if (transaction.type === FINANCIAL_TX.SALE) {
      salesMinor += transaction.amountMinor;
      if (transaction.orderId) paidOrders.add(transaction.orderId);
      addMethod(methods, methodKey, methodName, methodIsCash, transaction.amountMinor);
      const channelKey = transaction.order?.channel ?? "OTHER";
      const channelName = channelKey === "DELIVERY" ? "توصيل" : channelKey === "DINE_IN" ? "داخل المطعم" : channelKey;
      const channel = channels.get(channelKey) ?? { name: channelName, amountMinor: 0 };
      channel.amountMinor += transaction.amountMinor;
      channels.set(channelKey, channel);
    } else if (transaction.type === FINANCIAL_TX.REFUND) {
      refundsMinor += transaction.amountMinor;
      addMethod(methods, methodKey, methodName, methodIsCash, -transaction.amountMinor);
    } else if (transaction.type === FINANCIAL_TX.EXPENSE) {
      expensesMinor += transaction.amountMinor;
      addMethod(expenseMethods, methodKey, methodName, methodIsCash, transaction.amountMinor);
      const groupKey = transaction.expense?.category.group ?? "OPERATIONAL";
      const groupName = EXPENSE_GROUP_LABEL[groupKey] ?? groupKey;
      const group = expenseGroups.get(groupKey) ?? { name: groupName, amountMinor: 0 };
      group.amountMinor += transaction.amountMinor;
      expenseGroups.set(groupKey, group);

      const categoryKey = `${transaction.expense?.category.group ?? "OPERATIONAL"}:${transaction.expense?.category.name ?? "أخرى"}`;
      const category = expenseCategories.get(categoryKey) ?? {
        name: transaction.expense?.category.name ?? "أخرى",
        group: transaction.expense?.category.group ?? "OPERATIONAL",
        amountMinor: 0
      };
      category.amountMinor += transaction.amountMinor;
      expenseCategories.set(categoryKey, category);

      if (transaction.actor) {
        const employee = expenseEmployees.get(transaction.actor.id) ?? {
          name: transaction.actor.name,
          amountMinor: 0
        };
        employee.amountMinor += transaction.amountMinor;
        expenseEmployees.set(transaction.actor.id, employee);
      }
    } else if (
      transaction.type === FINANCIAL_TX.ADJUSTMENT &&
      transaction.expenseId &&
      transaction.direction === "IN"
    ) {
      expensesMinor -= transaction.amountMinor;
      addMethod(expenseMethods, methodKey, methodName, methodIsCash, -transaction.amountMinor);
      const groupKey = transaction.expense?.category.group ?? "OPERATIONAL";
      const groupName = EXPENSE_GROUP_LABEL[groupKey] ?? groupKey;
      const group = expenseGroups.get(groupKey) ?? { name: groupName, amountMinor: 0 };
      group.amountMinor -= transaction.amountMinor;
      expenseGroups.set(groupKey, group);

      const categoryKey = `${transaction.expense?.category.group ?? "OPERATIONAL"}:${transaction.expense?.category.name ?? "أخرى"}`;
      const category = expenseCategories.get(categoryKey) ?? {
        name: transaction.expense?.category.name ?? "أخرى",
        group: transaction.expense?.category.group ?? "OPERATIONAL",
        amountMinor: 0
      };
      category.amountMinor -= transaction.amountMinor;
      expenseCategories.set(categoryKey, category);

      if (transaction.actor) {
        const employee = expenseEmployees.get(transaction.actor.id) ?? {
          name: transaction.actor.name,
          amountMinor: 0
        };
        employee.amountMinor -= transaction.amountMinor;
        expenseEmployees.set(transaction.actor.id, employee);
      }
    }
  }

  const netSalesMinor = salesMinor - refundsMinor;

  return {
    revenue: {
      salesMinor,
      refundsMinor,
      netSalesMinor,
      ordersCount: paidOrders.size,
      averageInvoiceMinor: paidOrders.size > 0 ? Math.round(salesMinor / paidOrders.size) : 0,
      byMethod: methodList(methods, netSalesMinor),
      byChannel: groupList(channels, salesMinor)
    },
    expenses: {
      totalMinor: expensesMinor,
      byGroup: groupList(expenseGroups, expensesMinor),
      byCategory: [...expenseCategories.entries()]
        .map(([key, value]) => ({
          key,
          name: value.name,
          group: value.group,
          amountMinor: value.amountMinor,
          percent: expensesMinor > 0 ? (value.amountMinor / expensesMinor) * 100 : 0
        }))
        .sort((a, b) => b.amountMinor - a.amountMinor),
      byMethod: methodList(expenseMethods, expensesMinor),
      byEmployee: [...expenseEmployees.entries()]
        .map(([key, value]) => ({
          key,
          name: value.name,
          amountMinor: value.amountMinor,
          percent: expensesMinor > 0 ? (value.amountMinor / expensesMinor) * 100 : 0
        }))
        .sort((a, b) => b.amountMinor - a.amountMinor)
    },
    netResultMinor: computeNetResult({
      salesMinor,
      refundsMinor,
      expensesMinor
    })
  };
}

export async function getMonthlyReport(
  branchId: string,
  input: { from?: string; to?: string; month?: string; compareFrom?: string; compareTo?: string }
): Promise<MonthlyReport> {
  const settings = await getFinanceSettings(branchId);
  const today = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);
  const monthRange = monthBusinessRange(
    input.month && /^\d{4}-\d{2}$/.test(input.month)
      ? input.month
      : today.slice(0, 7)
  );
  const from = parseDateInput(input.from, monthRange.from);
  const to = parseDateInput(input.to, monthRange.to);

  const current = await buildReport(branchId, from, to);

  let compareFrom = input.compareFrom;
  let compareTo = input.compareTo;
  if (!compareFrom || !compareTo) {
    const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
    const [toYear, toMonth, toDay] = to.split("-").map(Number);
    const start = Date.UTC(fromYear, fromMonth - 1, fromDay);
    const end = Date.UTC(toYear, toMonth - 1, toDay);
    const days = Math.max(1, Math.round((end - start) / 86_400_000) + 1);
    compareTo = addDaysToDateKey(from, -1);
    compareFrom = addDaysToDateKey(compareTo, -(days - 1));
  }

  const previous = await buildReport(branchId, compareFrom, compareTo);

  return {
    from,
    to,
    ...current,
    comparison: {
      from: compareFrom,
      to: compareTo,
      revenueChangePercent: percentChange(current.revenue.netSalesMinor, previous.revenue.netSalesMinor),
      expensesChangePercent: percentChange(current.expenses.totalMinor, previous.expenses.totalMinor),
      netResultChangePercent: percentChange(current.netResultMinor, previous.netResultMinor),
      previous: {
        salesMinor: previous.revenue.salesMinor,
        refundsMinor: previous.revenue.refundsMinor,
        expensesMinor: previous.expenses.totalMinor,
        netResultMinor: previous.netResultMinor
      }
    }
  };
}

export async function getClosingPreview(branchId: string, requestedBusinessDate?: string) {
  const summary = await getDailySummary(branchId, requestedBusinessDate);
  const [openShiftRecord, closing] = await Promise.all([
    db.cashShift.findFirst({
      where: { branchId, status: "OPEN" },
      include: shiftInclude,
      orderBy: { openedAt: "desc" }
    }),
    db.dailyClosing.findUnique({
      where: { branchId_businessDate: { branchId, businessDate: summary.businessDate } }
    })
  ]);

  const openShiftViews = openShiftRecord
    ? await loadShiftViews(branchId, [openShiftRecord])
    : [];

  return {
    summary,
    openShift: openShiftViews[0] ?? null,
    closing: closing
      ? {
          id: closing.id,
          status: closing.status,
          closedAt: closing.closedAt.toISOString(),
          reopenedAt: closing.reopenedAt?.toISOString() ?? null,
          note: closing.note
        }
      : null
  };
}

export async function closeBusinessDay(
  branchId: string,
  actor: SessionUser,
  input: { businessDate?: string; note?: string }
) {
  const summary = await getDailySummary(branchId, input.businessDate);

  return db.$transaction(async (tx) => {
    const openShift = await tx.cashShift.findFirst({
      where: { branchId, status: "OPEN" }
    });
    if (openShift) {
      throw new AppError(
        "أغلق وردية الصندوق الحالية قبل إغلاق اليوم المالي",
        409,
        "OPEN_SHIFT_EXISTS"
      );
    }
    const existing = await tx.dailyClosing.findUnique({
      where: { branchId_businessDate: { branchId, businessDate: summary.businessDate } }
    });
    if (existing?.status === "CLOSED") {
      throw new AppError("هذا اليوم المالي مغلق مسبقاً", 409, "ALREADY_CLOSED");
    }

    const totalsJson = JSON.stringify(summary);
    const closing = existing
      ? await tx.dailyClosing.update({
          where: { id: existing.id },
          data: {
            status: "CLOSED",
            totalsJson,
            closedAt: new Date(),
            closedByUserId: actor.id,
            note: input.note?.trim() || null
          }
        })
      : await tx.dailyClosing.create({
          data: {
            branchId,
            businessDate: summary.businessDate,
            status: "CLOSED",
            totalsJson,
            closedByUserId: actor.id,
            note: input.note?.trim() || null
          }
        });

    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "DailyClosing",
      entityId: closing.id,
      action: "BUSINESS_DAY_CLOSED",
      after: {
        businessDate: summary.businessDate,
        salesMinor: summary.salesMinor,
        expensesMinor: summary.expensesMinor,
        expectedCashMinor: summary.expectedCashMinor
      }
    });

    return { closing, summary };
  });
}

export async function reopenBusinessDay(
  branchId: string,
  actor: SessionUser,
  input: { businessDate: string; note?: string }
) {
  const businessDate = parseDateInput(input.businessDate, input.businessDate);
  return db.$transaction(async (tx) => {
    const closing = await tx.dailyClosing.findUnique({
      where: { branchId_businessDate: { branchId, businessDate } }
    });
    if (!closing) throw new AppError("لا يوجد إغلاق لهذا اليوم", 404, "NOT_FOUND");
    if (closing.status === "REOPENED") return closing;
    const updated = await tx.dailyClosing.update({
      where: { id: closing.id },
      data: {
        status: "REOPENED",
        reopenedAt: new Date(),
        reopenedByUserId: actor.id,
        note: input.note?.trim() || closing.note
      }
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      entityType: "DailyClosing",
      entityId: closing.id,
      action: "BUSINESS_DAY_REOPENED",
      before: { status: closing.status },
      after: { status: "REOPENED", reason: input.note ?? null }
    });
    return updated;
  });
}

// ───────────────────────────── الاسترجاع ─────────────────────────────

export async function refundOrder(
  branchId: string,
  actor: SessionUser,
  input: { orderId?: string; orderNumber?: number; reason?: string }
) {
  const settings = await getFinanceSettings(branchId);
  const businessDate = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);

  return db.$transaction(
    async (tx) => {
      const order = input.orderId
        ? await tx.order.findFirst({
            where: { id: input.orderId, branchId },
            include: { invoice: true }
          })
        : await tx.order.findFirst({
            where: { orderNumber: input.orderNumber, branchId },
            include: { invoice: true },
            orderBy: { createdAt: "desc" }
          });

      if (!order) throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
      if (!order.invoice) throw new AppError("الفاتورة غير موجودة", 404, "NOT_FOUND");
      if (order.paymentStatus !== "PAID" || order.refundedAt) {
        throw new AppError("لا يمكن استرجاع هذا الطلب", 409, "NOT_REFUNDABLE");
      }

      await assertBusinessDayWritable(tx, branchId, businessDate, actor);
      const refunds = await postOrderRefund(tx, {
        branchId,
        orderId: order.id,
        invoiceId: order.invoice.id,
        actorUserId: actor.id,
        businessDate,
        reason: input.reason
      });
      const refundedMinor = refunds.reduce(
        (sum, refund) => sum + refund.payment.amountMinor,
        0
      );

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "REFUNDED",
          refundedAt: new Date(),
          refundedMinor,
          refundedByUserId: actor.id
        }
      });

      await writeAudit(tx, {
        actorUserId: actor.id,
        entityType: "Order",
        entityId: order.id,
        action: "ORDER_REFUNDED",
        after: {
          orderNumber: order.orderNumber,
          refundedMinor,
          reason: input.reason ?? null,
          businessDate
        }
      });

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        refundedMinor,
        paymentsCount: refunds.length
      };
    },
    { isolationLevel: "Serializable" }
  );
}
