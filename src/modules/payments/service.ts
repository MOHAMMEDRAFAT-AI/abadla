import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http";
import { DELIVERY_STATUS, INVOICE_STATUS, PAYMENT_STATUS } from "@/lib/constants";
import { toBusinessDate } from "@/lib/finance";
import { getFinanceSettings } from "@/modules/finance/settings";
import { postSalePayments } from "@/modules/finance/ledger";

export type InitiatePaymentInput = {
  orderId: string;
  orderNumber: number;
  amountMinor: number;
  customerName: string;
  customerPhone: string;
  origin: string;
};

export type InitiatePaymentResult = {
  provider: "JAWWAL_PAY";
  checkoutUrl: string;
  externalRef: string;
};

export function isJawwalLiveConfigured() {
  return (
    process.env.PAYMENT_PROVIDER === "jawwal_pay" &&
    !!process.env.JAWWAL_PAY_API_URL &&
    !!process.env.JAWWAL_PAY_MERCHANT_ID &&
    !!process.env.JAWWAL_PAY_API_KEY
  );
}

/**
 * إنشاء جلسة دفع عبر جوّال باي (أو وضع المحاكاة محلياً عند غياب المفاتيح).
 */
export async function initiateJawwalPayment(
  input: InitiatePaymentInput
): Promise<InitiatePaymentResult> {
  const baseUrl = (process.env.APP_URL || input.origin).replace(/\/$/, "");
  const externalRef = `JP-${input.orderNumber}-${randomUUID().slice(0, 8).toUpperCase()}`;

  if (isJawwalLiveConfigured()) {
    const apiUrl = process.env.JAWWAL_PAY_API_URL!.replace(/\/$/, "");
    const response = await fetch(`${apiUrl}/payments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.JAWWAL_PAY_API_KEY}`,
        "X-Merchant-Id": process.env.JAWWAL_PAY_MERCHANT_ID!
      },
      body: JSON.stringify({
        merchantId: process.env.JAWWAL_PAY_MERCHANT_ID,
        reference: externalRef,
        orderId: input.orderId,
        amount: Number((input.amountMinor / 100).toFixed(2)),
        currency: "ILS",
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        returnUrl: `${baseUrl}/api/payments/jawwal/callback?orderId=${encodeURIComponent(input.orderId)}&ref=${encodeURIComponent(externalRef)}`,
        callbackUrl: `${baseUrl}/api/payments/jawwal/callback`
      })
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new AppError(
        `تعذّر بدء الدفع عبر جوّال باي (${response.status})`,
        502,
        "PAYMENT_GATEWAY_ERROR"
      );
    }

    const payload = (await response.json()) as {
      checkoutUrl?: string;
      paymentUrl?: string;
      url?: string;
      transactionId?: string;
    };
    const checkoutUrl = payload.checkoutUrl ?? payload.paymentUrl ?? payload.url;
    if (!checkoutUrl) {
      throw new AppError("استجابة غير مكتملة من بوابة جوّال باي", 502, "PAYMENT_GATEWAY_ERROR");
    }
    return {
      provider: "JAWWAL_PAY",
      checkoutUrl,
      externalRef: payload.transactionId ?? externalRef
    };
  }

  // وضع المحاكاة الآمن للتطوير والاختبار
  return {
    provider: "JAWWAL_PAY",
    checkoutUrl: `${baseUrl}/api/payments/jawwal/mock?orderId=${encodeURIComponent(input.orderId)}&ref=${encodeURIComponent(externalRef)}`,
    externalRef
  };
}

/**
 * تأكيد الدفع الإلكتروني لطلب توصيل وإظهاره في طابور الدليفري.
 */
export async function completeDeliveryPayment(
  orderId: string,
  externalRef: string,
  rawResponse?: string
) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { invoice: true }
    });
    if (!order || !order.invoice) {
      throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
    }

    if (order.paymentStatus === PAYMENT_STATUS.PAID) {
      return { alreadyPaid: true, publicToken: order.publicToken };
    }

    const now = new Date();
    await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: PAYMENT_STATUS.PAID,
        paidAt: now,
        deliveryStatus: order.deliveryStatus ?? DELIVERY_STATUS.PENDING
      }
    });

    await tx.invoice.update({
      where: { id: order.invoice.id },
      data: {
        status: INVOICE_STATUS.ISSUED,
        issuedAt: order.invoice.issuedAt ?? now,
        lockedAt: order.invoice.lockedAt ?? now,
        paidAt: now
      }
    });

    const settings = await getFinanceSettings(order.branchId);
    const businessDate = toBusinessDate(
      now,
      settings.businessDayStartHour,
      settings.timeZone
    );
    await postSalePayments(tx, {
      branchId: order.branchId,
      orderId: order.id,
      invoiceId: order.invoice.id,
      actorUserId: null,
      businessDate,
      payments: [{ methodKey: "JAWWAL_PAY", amountMinor: order.invoice.totalMinor }],
      subtotalMinor: order.invoice.subtotalMinor,
      discountMinor: order.invoice.discountMinor,
      externalRef,
      rawResponse: rawResponse ?? null,
      idempotencyPrefix: `delivery:${order.id}`,
      description: "تحصيل مبيعات توصيل عبر جوال بي"
    });

    await tx.auditLog.create({
      data: {
        entityType: "Order",
        entityId: order.id,
        action: "DELIVERY_PAYMENT_COMPLETED",
        afterJson: JSON.stringify({
          provider: "JAWWAL_PAY",
          externalRef,
          amountMinor: order.invoice.totalMinor
        })
      }
    });

    return { alreadyPaid: false, publicToken: order.publicToken };
  });
}

export async function failDeliveryPayment(
  orderId: string,
  externalRef?: string,
  rawResponse?: string
) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { invoice: true }
    });
    if (!order || !order.invoice) {
      throw new AppError("الطلب غير موجود", 404, "NOT_FOUND");
    }
    if (order.paymentStatus === PAYMENT_STATUS.PAID) {
      return { publicToken: order.publicToken };
    }

    await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: PAYMENT_STATUS.FAILED }
    });

    await tx.payment.create({
      data: {
        invoiceId: order.invoice.id,
        method: "JAWWAL_PAY",
        provider: "JAWWAL_PAY",
        amountMinor: order.invoice.totalMinor,
        status: "FAILED",
        reference: externalRef ?? null,
        externalRef: externalRef ?? null,
        rawResponse: rawResponse ?? null
      }
    });

    return { publicToken: order.publicToken };
  });
}
