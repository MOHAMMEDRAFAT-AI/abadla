import { NextResponse } from "next/server";
import { completeDeliveryPayment, failDeliveryPayment } from "@/modules/payments/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const orderId = url.searchParams.get("orderId");
    const ref = url.searchParams.get("ref") ?? "JAWWAL-RETURN";
    const status = (url.searchParams.get("status") ?? "success").toLowerCase();

    if (!orderId) {
      return NextResponse.redirect(new URL("/", url.origin));
    }

    if (status === "failed" || status === "cancelled" || status === "cancel") {
      const { publicToken } = await failDeliveryPayment(orderId, ref, url.search);
      return NextResponse.redirect(new URL(`/order/${publicToken}`, url.origin));
    }

    const { publicToken } = await completeDeliveryPayment(orderId, ref, url.search);
    return NextResponse.redirect(new URL(`/order/${publicToken}`, url.origin));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const secret = process.env.JAWWAL_PAY_WEBHOOK_SECRET;
    if (secret) {
      const header = request.headers.get("x-webhook-secret") ?? request.headers.get("x-jawwal-signature");
      if (header !== secret) {
        return NextResponse.json({ ok: false, error: "توقيع غير صالح" }, { status: 401 });
      }
    }

    const raw = await request.text();
    const body = JSON.parse(raw) as {
      orderId?: string;
      reference?: string;
      transactionId?: string;
      status?: string;
    };

    if (!body.orderId) {
      return NextResponse.json({ ok: false, error: "orderId مطلوب" }, { status: 400 });
    }

    const ref = body.transactionId ?? body.reference ?? "JAWWAL-WEBHOOK";
    const status = (body.status ?? "COMPLETED").toUpperCase();

    if (status === "FAILED" || status === "CANCELLED") {
      await failDeliveryPayment(body.orderId, ref, raw);
      return ok({ status: "FAILED" });
    }

    const result = await completeDeliveryPayment(body.orderId, ref, raw);
    return ok({ status: "PAID", ...result });
  } catch (error) {
    return handleError(error);
  }
}
