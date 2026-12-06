import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { completeDeliveryPayment, failDeliveryPayment, isJawwalLiveConfigured } from "@/modules/payments/service";
import { moneyWithCurrency } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (isJawwalLiveConfigured()) {
    return NextResponse.json({ ok: false, error: "وضع المحاكاة معطّل في الإنتاج" }, { status: 404 });
  }

  const url = new URL(request.url);
  const orderId = url.searchParams.get("orderId") ?? "";
  const ref = url.searchParams.get("ref") ?? "MOCK-JP";
  const action = url.searchParams.get("action");

  if (!orderId) {
    return NextResponse.redirect(new URL("/", url.origin));
  }

  if (action === "pay") {
    const { publicToken } = await completeDeliveryPayment(orderId, ref, "MOCK_APPROVED");
    return NextResponse.redirect(new URL(`/order/${publicToken}`, url.origin));
  }

  if (action === "fail") {
    const { publicToken } = await failDeliveryPayment(orderId, ref, "MOCK_CANCELLED");
    return NextResponse.redirect(new URL(`/order/${publicToken}`, url.origin));
  }

  const order = await db.order.findUnique({
    where: { id: orderId },
    include: { invoice: true }
  });

  if (!order) {
    return NextResponse.redirect(new URL("/", url.origin));
  }

  const amount = moneyWithCurrency(order.invoice?.totalMinor ?? 0);
  const payUrl = `/api/payments/jawwal/mock?orderId=${encodeURIComponent(orderId)}&ref=${encodeURIComponent(ref)}&action=pay`;
  const failUrl = `/api/payments/jawwal/mock?orderId=${encodeURIComponent(orderId)}&ref=${encodeURIComponent(ref)}&action=fail`;

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>جوّال باي — بوابة الدفع التجريبية</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f7f1e4; color: #171310; margin: 0; display: grid; place-items: center; min-height: 100dvh; padding: 16px; }
    .card { background: #fff; border: 1px solid rgba(23,19,16,.12); border-radius: 24px; max-width: 400px; width: 100%; padding: 28px; box-shadow: 0 24px 60px -30px rgba(23,19,16,.35); text-align: center; }
    .badge { display: inline-block; background: #e9a93a33; color: #8a5a05; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; }
    h1 { margin: 14px 0 4px; font-size: 22px; }
    .amount { font-size: 32px; font-weight: 800; color: #9e2b2b; margin: 16px 0; }
    .meta { font-size: 13px; color: rgba(23,19,16,.6); margin-bottom: 22px; }
    .btn { display: block; width: 100%; box-sizing: border-box; padding: 13px 16px; border-radius: 14px; font-weight: 700; font-size: 14px; text-decoration: none; margin-top: 10px; }
    .btn-pay { background: #171310; color: #f7f1e4; }
    .btn-fail { background: transparent; color: #9e2b2b; border: 1px solid rgba(158,43,43,.3); }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">وضع الاختبار · جوّال باي</span>
    <h1>تأكيد الدفع لطلب التوصيل #${order.orderNumber}</h1>
    <div class="amount">${amount}</div>
    <p class="meta">المستلم: ${order.deliveryName ?? "—"}<br/>المرجع: ${ref}</p>
    <a class="btn btn-pay" href="${payUrl}">إتمام الدفع عبر جوّال باي</a>
    <a class="btn btn-fail" href="${failUrl}">إلغاء الدفع</a>
  </div>
</body>
</html>`;

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" }
  });
}
