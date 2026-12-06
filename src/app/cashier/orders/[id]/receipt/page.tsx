import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getReceipt } from "@/modules/billing/service";
import { CURRENCY, formatDate, formatTime, money, num } from "@/lib/money";
import { PrintButton } from "@/components/cashier/PrintButton";
import { ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "فاتورة الطلب",
  robots: { index: false, follow: false }
};

export default async function ReceiptPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let user;
  try {
    user = await requirePermission(PERMISSIONS.INVOICE_PRINT);
  } catch {
    redirect("/login");
  }

  let order;
  try {
    order = await getReceipt(user.branchId, id);
  } catch {
    notFound();
  }

  const invoice = order.invoice!;
  const items = invoice.items;

  return (
    <div className="min-h-dvh bg-[#e8e1d3] px-4 py-6 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-5 flex max-w-[420px] items-center justify-between">
        <a href="/cashier" className="btn-ghost btn-sm">
          <ArrowRight className="h-3.5 w-3.5" /> رجوع للطلبات
        </a>
        <div className="flex items-center gap-2">
          <span className="chip">{num(invoice.invoiceNumber)} فاتورة</span>
          <PrintButton />
        </div>
      </div>

      <article className="receipt-sheet mx-auto w-[80mm] rounded-md bg-white px-[5mm] py-[6mm] text-ink shadow-[0_20px_60px_-30px_rgba(0,0,0,.5)]">
        <header className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/mark.svg" alt="" className="mx-auto h-11 w-11 rounded-xl" />
          <h1 className="mt-2 font-display text-[26px] leading-none">شاورما العبادلة</h1>
          <p className="mt-1 text-[9px] tracking-wide text-ink/60">على الفحم · من القلب</p>
          <p className="mt-2 text-[9px] leading-relaxed text-ink/60">
            {order.branch.address}
            <br />
            هاتف: {order.branch.phone ?? "—"}
          </p>
        </header>

        <div className="my-3 border-t border-dashed border-ink/30" />

        <section className="grid grid-cols-2 gap-y-1 text-[10px]">
          <span className="text-ink/55">رقم الطلب</span>
          <span className="text-left font-bold tabular-nums">#{num(order.orderNumber)}</span>
          <span className="text-ink/55">الطاولة</span>
          {order.channel === "DELIVERY" ? (
            <>
              <span className="text-ink/55">القناة</span>
              <span className="text-left font-bold">توصيل (دليفري)</span>
              <span className="text-ink/55">المستلم</span>
              <span className="text-left font-bold">{order.deliveryName ?? "—"}</span>
              <span className="text-ink/55">الجوال</span>
              <span className="text-left tabular-nums" dir="ltr">
                {order.deliveryPhone ?? "—"}
              </span>
              <span className="text-ink/55">العنوان</span>
              <span className="text-left">{order.deliveryAddress ?? "—"}</span>
            </>
          ) : (
            <>
                  <span className="text-left font-bold">
                {order.table ? num(order.table.number) : "بدون طاولة"}
              </span>
            </>
          )}
          <span className="text-ink/55">التاريخ</span>
          <span className="text-left">{formatDate(invoice.issuedAt ?? order.createdAt)}</span>
          <span className="text-ink/55">الوقت</span>
          <span className="text-left tabular-nums">
            {formatTime(invoice.issuedAt ?? order.createdAt)}
          </span>
          <span className="text-ink/55">الكاشير</span>
          <span className="text-left">{invoice.confirmedBy?.name ?? "—"}</span>
          {invoice.paidAt ? (
            <>
              <span className="text-ink/55">الدفع</span>
              <span className="text-left font-bold">
                تم الدفع · {formatTime(invoice.paidAt)}
              </span>
            </>
          ) : null}
        </section>

        <div className="my-3 border-t border-dashed border-ink/30" />

        <table className="w-full text-[10px]">
          <thead>
            <tr className="border-b border-ink/20 text-ink/55">
              <th className="pb-1.5 text-right font-semibold">الصنف</th>
              <th className="pb-1.5 text-center font-semibold">كمية</th>
              <th className="pb-1.5 text-left font-semibold">السعر</th>
              <th className="pb-1.5 text-left font-semibold">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="py-1.5 pl-1">
                  <p className="font-bold leading-snug">{item.nameSnapshot}</p>
                  {item.options.length > 0 ? (
                    <p className="mt-0.5 text-[8.5px] leading-snug text-ink/55">
                      {item.options.map((option) => option.nameSnapshot).join(" · ")}
                    </p>
                  ) : null}
                  {item.note ? (
                    <p className="mt-0.5 text-[8.5px] leading-snug text-ink/70">
                      ملاحظة: {item.note}
                    </p>
                  ) : null}
                </td>
                <td className="py-1.5 text-center tabular-nums">{num(item.quantity)}</td>
                <td className="py-1.5 text-left tabular-nums">{money(item.unitPriceMinor)}</td>
                <td className="py-1.5 text-left font-bold tabular-nums">
                  {money(item.lineTotalMinor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="my-3 border-t border-dashed border-ink/30" />

        <section className="space-y-1 text-[10px]">
          <div className="flex justify-between">
            <span className="text-ink/55">المجموع الفرعي</span>
            <span className="tabular-nums">{money(invoice.subtotalMinor)}</span>
          </div>
          {invoice.discountMinor > 0 ? (
            <div className="flex justify-between">
              <span className="text-ink/55">الخصم</span>
              <span className="tabular-nums">- {money(invoice.discountMinor)}</span>
            </div>
          ) : null}
          <div className="mt-1 flex items-end justify-between border-t border-ink/20 pt-2">
            <span className="text-[12px] font-bold">الإجمالي النهائي</span>
            <span className="font-display text-[22px] leading-none tabular-nums">
              {money(invoice.totalMinor)} <span className="font-sans text-[10px]">{CURRENCY}</span>
            </span>
          </div>
          <p className="text-left text-[8px] text-ink/45">شامل ضريبة القيمة المضافة</p>
        </section>

        {invoice.note ? (
          <>
            <div className="my-3 border-t border-dashed border-ink/30" />
            <p className="text-[9px] leading-relaxed text-ink/70">
              <span className="font-bold">ملاحظة: </span>
              {invoice.note}
            </p>
          </>
        ) : null}

        <div className="my-3 border-t border-dashed border-ink/30" />

        <footer className="text-center">
          <p className="font-display text-[15px]">بالهناء والشفاء</p>
          <p className="mt-1 text-[8.5px] leading-relaxed text-ink/55">
            شكراً لزيارتكم شاورما العبادلة
            <br />
            نراكم قريباً على الفحم
          </p>
          <p className="mt-2 text-[8px] text-ink/40">
            {invoice.paidAt ? "فاتورة مدفوعة ومقفلة" : "فاتورة معتمدة"} ·{" "}
            {formatDate(invoice.issuedAt ?? order.createdAt)}
          </p>
          <div className="mx-auto mt-2 flex w-fit items-end gap-[2px]" aria-hidden>
            {[3, 1, 2, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1].map(
              (height, index) => (
                <span
                  key={index}
                  className="block w-[1.5px] bg-ink"
                  style={{ height: `${6 + height * 2}px` }}
                />
              )
            )}
          </div>
          <p className="mt-1 text-[7px] tracking-widest text-ink/35 tabular-nums">
            {String(order.orderNumber).padStart(6, "0")} · {String(invoice.invoiceNumber).padStart(6, "0")}
          </p>
        </footer>
      </article>

      <p className="no-print mx-auto mt-4 max-w-[420px] text-center text-[10px] text-ink/40">
        مهيأة لطابعة حرارية بعرض 80mm — استخدم طباعة المتصفح دون تغيير الحجم.
      </p>
    </div>
  );
}
