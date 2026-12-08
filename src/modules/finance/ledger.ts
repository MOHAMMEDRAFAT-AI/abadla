import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { AppError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/constants";
import type { SessionUser } from "@/lib/auth";
import {
  DEFAULT_PAYMENT_METHODS,
  FINANCIAL_TX,
  type FinancialTxType
} from "@/lib/finance";

export type Tx = Prisma.TransactionClient;

export type PaymentMethodSnapshot = {
  id: string;
  key: string;
  name: string;
  isCash: boolean;
};

function transactionReference(businessDate: string): string {
  const day = businessDate.replace(/-/g, "");
  return `FT-${day}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/** يجلب وسيلة الدفع أو ينشئ الافتراضية إن كانت قاعدة البيانات قديمة. */
export async function resolvePaymentMethod(
  tx: Tx,
  branchId: string,
  key: string
): Promise<PaymentMethodSnapshot> {
  const cleanKey = key.trim().toUpperCase();
  let method = await tx.paymentMethod.findFirst({
    where: { branchId, key: cleanKey }
  });

  if (!method) {
    const fallback = DEFAULT_PAYMENT_METHODS.find((item) => item.key === cleanKey);
    if (!fallback) {
      throw new AppError("وسيلة الدفع غير معروفة", 422, "PAYMENT_METHOD_INVALID");
    }
    method = await tx.paymentMethod.create({
      data: {
        branchId,
        key: fallback.key,
        name: fallback.name,
        kind: fallback.kind,
        isCash: fallback.isCash,
        sortOrder: fallback.sortOrder
      }
    });
  }

  if (!method.isActive) {
    throw new AppError("وسيلة الدفع غير مفعّلة حالياً", 422, "PAYMENT_METHOD_INACTIVE");
  }

  return { id: method.id, key: method.key, name: method.name, isCash: method.isCash };
}

export async function getOpenShift(tx: Tx, branchId: string) {
  return tx.cashShift.findFirst({
    where: { branchId, status: "OPEN" },
    orderBy: { openedAt: "desc" }
  });
}

export async function getExpectedCash(tx: Tx, branchId: string): Promise<number> {
  const register = await tx.cashRegister.findUnique({ where: { branchId } });
  const aggregate = await tx.financialTransaction.aggregate({
    where: { branchId, status: "POSTED" },
    _sum: { cashDeltaMinor: true }
  });
  return (register?.openingBalanceMinor ?? 0) + (aggregate._sum.cashDeltaMinor ?? 0);
}

export async function writeAudit(
  tx: Tx,
  input: {
    actorUserId?: string | null;
    entityType: string;
    entityId: string;
    action: string;
    before?: unknown;
    after?: unknown;
  }
) {
  await tx.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      beforeJson: input.before === undefined ? null : JSON.stringify(input.before),
      afterJson: input.after === undefined ? null : JSON.stringify(input.after)
    }
  });
}

/**
 * يمنع الكتابة على يوم مالي مغلق إلا بصلاحية تسوية صريحة، ويسجّل تجاوزاً في التدقيق.
 */
export async function assertBusinessDayWritable(
  tx: Tx,
  branchId: string,
  businessDate: string,
  actor: SessionUser
) {
  const closing = await tx.dailyClosing.findUnique({
    where: { branchId_businessDate: { branchId, businessDate } }
  });
  if (!closing || closing.status !== "CLOSED") return;

  if (!actor.permissions.includes(PERMISSIONS.FINANCE_ADJUST)) {
    throw new AppError(
      "اليوم المالي مغلق — لا يمكن تسجيل حركة جديدة دون صلاحية تسوية",
      409,
      "BUSINESS_DAY_CLOSED"
    );
  }

  await writeAudit(tx, {
    actorUserId: actor.id,
    entityType: "DailyClosing",
    entityId: closing.id,
    action: "CLOSED_DAY_OVERRIDE",
    after: { businessDate, actor: actor.name }
  });
}

export type CreateFinancialTxInput = {
  branchId: string;
  type: FinancialTxType;
  direction: "IN" | "OUT";
  amountMinor: number;
  paymentMethod?: PaymentMethodSnapshot | null;
  businessDate: string;
  cashDeltaMinor?: number;
  occurredAt?: Date;
  actorUserId?: string | null;
  cashShiftId?: string | null;
  orderId?: string | null;
  invoiceId?: string | null;
  paymentId?: string | null;
  expenseId?: string | null;
  description?: string | null;
  idempotencyKey?: string | null;
  status?: string;
  reversalOfId?: string | null;
};

export async function createFinancialTransaction(tx: Tx, input: CreateFinancialTxInput) {
  if (input.idempotencyKey) {
    const existing = await tx.financialTransaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey }
    });
    if (existing) return existing;
  }

  const cashDelta =
    input.cashDeltaMinor ??
    (input.paymentMethod?.isCash
      ? input.direction === "IN"
        ? input.amountMinor
        : -input.amountMinor
      : 0);

  return tx.financialTransaction.create({
    data: {
      reference: transactionReference(input.businessDate),
      branchId: input.branchId,
      type: input.type,
      direction: input.direction,
      amountMinor: input.amountMinor,
      cashDeltaMinor: cashDelta,
      paymentMethodId: input.paymentMethod?.id ?? null,
      paymentMethodKey: input.paymentMethod?.key ?? null,
      businessDate: input.businessDate,
      occurredAt: input.occurredAt ?? new Date(),
      actorUserId: input.actorUserId ?? null,
      cashShiftId: input.cashShiftId ?? null,
      orderId: input.orderId ?? null,
      invoiceId: input.invoiceId ?? null,
      paymentId: input.paymentId ?? null,
      expenseId: input.expenseId ?? null,
      description: input.description ?? null,
      status: input.status ?? "POSTED",
      idempotencyKey: input.idempotencyKey ?? null,
      reversalOfId: input.reversalOfId ?? null
    }
  });
}

export type SalePaymentInput = { methodKey: string; amountMinor: number };

/**
 * يسجّل دفعة أو عدة دفعات لفاتورة واحدة، وينشئ حركة مالية لكل دفعة.
 * يُستدعى داخل معاملة قاعدة البيانات نفسها التي تقفل الفاتورة.
 */
export async function postSalePayments(
  tx: Tx,
  input: {
    branchId: string;
    orderId: string;
    invoiceId: string;
    actorUserId: string | null;
    businessDate: string;
    payments: SalePaymentInput[];
    subtotalMinor?: number;
    discountMinor?: number;
    externalRef?: string | null;
    rawResponse?: string | null;
    idempotencyPrefix: string;
    description?: string;
  }
) {
  const shift = await getOpenShift(tx, input.branchId);
  const createdPayments = [];
  const createdTransactions = [];

  for (const [index, payment] of input.payments.entries()) {
    const method = await resolvePaymentMethod(tx, input.branchId, payment.methodKey);

    const record = await tx.payment.create({
      data: {
        invoiceId: input.invoiceId,
        method: method.key,
        provider: method.key,
        paymentMethodId: method.id,
        type: "PAYMENT",
        amountMinor: payment.amountMinor,
        subtotalMinor: input.subtotalMinor ?? 0,
        discountMinor: input.discountMinor ?? 0,
        status: "COMPLETED",
        externalRef: input.externalRef ?? null,
        rawResponse: input.rawResponse ?? null,
        actorUserId: input.actorUserId,
        cashShiftId: shift?.id ?? null,
        idempotencyKey: `${input.idempotencyPrefix}:payment:${index}`
      }
    });

    const transaction = await createFinancialTransaction(tx, {
      branchId: input.branchId,
      type: FINANCIAL_TX.SALE,
      direction: "IN",
      amountMinor: payment.amountMinor,
      paymentMethod: method,
      businessDate: input.businessDate,
      actorUserId: input.actorUserId,
      cashShiftId: shift?.id ?? null,
      orderId: input.orderId,
      invoiceId: input.invoiceId,
      paymentId: record.id,
      description: input.description ?? "تحصيل مبيعات",
      idempotencyKey: `${input.idempotencyPrefix}:tx:${index}`
    });

    createdPayments.push(record);
    createdTransactions.push(transaction);
  }

  return { payments: createdPayments, transactions: createdTransactions, shift };
}

/** يسجّل حركات عكسية كاملة لدفعات طلب مدفوع، دون حذف أي سجل أصلي. */
export async function postOrderRefund(
  tx: Tx,
  input: {
    branchId: string;
    orderId: string;
    invoiceId: string;
    actorUserId: string;
    businessDate: string;
    reason?: string;
    description?: string;
  }
) {
  const originalPayments = await tx.payment.findMany({
    where: {
      invoiceId: input.invoiceId,
      status: "COMPLETED",
      type: "PAYMENT"
    },
    include: { financialTransactions: true, paymentMethod: true },
    orderBy: { createdAt: "asc" }
  });

  if (originalPayments.length === 0) {
    throw new AppError("لا توجد دفعات مكتملة لاسترجاعها", 409, "NO_PAYMENTS");
  }

  const shift = await getOpenShift(tx, input.branchId);
  const refunds = [];

  for (const [index, payment] of originalPayments.entries()) {
    const method: PaymentMethodSnapshot = payment.paymentMethod
      ? {
          id: payment.paymentMethod.id,
          key: payment.paymentMethod.key,
          name: payment.paymentMethod.name,
          isCash: payment.paymentMethod.isCash
        }
      : await resolvePaymentMethod(tx, input.branchId, payment.method);

    const refundPayment = await tx.payment.create({
      data: {
        invoiceId: input.invoiceId,
        method: method.key,
        provider: method.key,
        paymentMethodId: method.id,
        type: "REFUND",
        amountMinor: payment.amountMinor,
        status: "COMPLETED",
        actorUserId: input.actorUserId,
        cashShiftId: shift?.id ?? null,
        idempotencyKey: `refund:${input.orderId}:${payment.id}`
      }
    });

    const originalTransaction = payment.financialTransactions.find(
      (transaction) => transaction.type === FINANCIAL_TX.SALE
    );

    const refundTransaction = await createFinancialTransaction(tx, {
      branchId: input.branchId,
      type: FINANCIAL_TX.REFUND,
      direction: "OUT",
      amountMinor: payment.amountMinor,
      paymentMethod: method,
      businessDate: input.businessDate,
      actorUserId: input.actorUserId,
      cashShiftId: shift?.id ?? null,
      orderId: input.orderId,
      invoiceId: input.invoiceId,
      paymentId: refundPayment.id,
      description: input.description ?? input.reason ?? "استرجاع مبلغ لزبون",
      idempotencyKey: `refund:tx:${input.orderId}:${index}`,
      reversalOfId: originalTransaction?.id ?? null
    });

    refunds.push({ payment: refundPayment, transaction: refundTransaction });
  }

  return refunds;
}
