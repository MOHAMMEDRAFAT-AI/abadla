"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Lock, RotateCcw, Wallet } from "lucide-react";
import type { DailySummary, ShiftView } from "@/modules/finance/types";
import { moneyWithCurrency, num } from "@/lib/money";
import { Badge, SectionCard } from "@/components/finance/ui";

type ClosingInfo = {
  id: string;
  status: string;
  closedAt: string;
  reopenedAt: string | null;
  note: string | null;
} | null;

export function ClosingManager({
  summary,
  openShift,
  closing,
  canReopen
}: {
  summary: DailySummary;
  openShift: ShiftView | null;
  closing: ClosingInfo;
  canReopen: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"close" | "reopen" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isClosed = closing?.status === "CLOSED";

  async function submit(action: "close" | "reopen") {
    if (busy) return;
    if (action === "close" && !window.confirm("تأكيد إغلاق اليوم المالي؟ سيُمنع تسجيل حركات جديدة دون صلاحية تسوية.")) {
      return;
    }
    if (action === "reopen" && !window.confirm("تأكيد إعادة فتح اليوم المالي المغلق؟")) return;
    setBusy(action);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/finance/closing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, businessDate: summary.businessDate, note: note.trim() || undefined })
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تنفيذ العملية");
      setNote("");
      setSuccess(action === "close" ? "تم إغلاق اليوم المالي وحفظ لقطة ثابتة." : "تم إعادة فتح اليوم المالي.");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "تعذّر تنفيذ العملية");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div className="flex items-start gap-2 rounded-2xl border border-sumac/25 bg-sumac/10 px-4 py-3 text-xs font-semibold text-sumac">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="flex items-start gap-2 rounded-2xl border border-parsley/30 bg-parsley/10 px-4 py-3 text-xs font-semibold text-parsley">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {success}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-ink/10 bg-white/80 p-4">
          <p className="text-[10px] font-semibold text-ink/45">المبيعات المحصلة</p>
          <p className="mt-1.5 font-display text-xl tabular-nums">{moneyWithCurrency(summary.salesMinor)}</p>
          <p className="mt-1 text-[10px] text-ink/40">{num(summary.paidOrdersCount)} فاتورة مدفوعة</p>
        </div>
        <div className="rounded-2xl border border-sumac/25 bg-sumac/10 p-4">
          <p className="text-[10px] font-semibold text-ink/45">المصروفات</p>
          <p className="mt-1.5 font-display text-xl tabular-nums">{moneyWithCurrency(summary.expensesMinor)}</p>
          <p className="mt-1 text-[10px] text-ink/40">نقداً {moneyWithCurrency(summary.cashExpensesMinor)}</p>
        </div>
        <div className="rounded-2xl border border-saffron/40 bg-saffron/10 p-4">
          <p className="text-[10px] font-semibold text-ink/45">الرصيد النقدي المتوقع</p>
          <p className="mt-1.5 font-display text-xl tabular-nums">{moneyWithCurrency(summary.expectedCashMinor)}</p>
          <p className="mt-1 text-[10px] text-ink/40">افتتاح {moneyWithCurrency(summary.openingBalanceMinor)}</p>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-white/80 p-4">
          <p className="text-[10px] font-semibold text-ink/45">صافي المقبوضات</p>
          <p className="mt-1.5 font-display text-xl tabular-nums">{moneyWithCurrency(summary.netCollectionsMinor)}</p>
          <p className="mt-1 text-[10px] text-ink/40">مرتجعات {moneyWithCurrency(summary.refundsMinor)}</p>
        </div>
      </div>

      <SectionCard
        title="حالة اليوم المالي"
        subtitle={`يوم العمل ${summary.businessDate} — يبدأ عند ساعة العمل المالية المحددة في الإعدادات، لا عند منتصف الليل.`}
        actions={
          <Badge tone={isClosed ? "negative" : "positive"}>
            {isClosed ? "مغلق" : "مفتوح للتسجيل"}
          </Badge>
        }
      >
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-ink/10 p-3">
            <p className="text-xs font-bold">إغلاق اليوم المالي</p>
            <p className="mt-1 text-[10px] leading-relaxed text-ink/40">
              يحفظ لقطة ثابتة من أرقام اليوم ويمنع تسجيل حركات جديدة دون صلاحية تسوية. يجب تسليم وردية الصندوق أولاً.
            </p>
            {openShift ? (
              <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-saffron/15 px-2.5 py-2 text-[10px] font-semibold text-[#8a5a05]">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                توجد وردية مفتوحة للموظف {openShift.employeeName}. سلّم الصندوق قبل الإغلاق.
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="block flex-1">
                <span className="label mb-1 block">ملاحظة الإغلاق (اختياري)</span>
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={500}
                  className="field py-2 text-xs"
                />
              </label>
              <button
                type="button"
                disabled={busy !== null || isClosed || Boolean(openShift)}
                onClick={() => submit("close")}
                className={clsx(
                  "btn-ink btn-sm",
                  (isClosed || openShift) && "opacity-50"
                )}
              >
                <Lock className="h-4 w-4" />
                {busy === "close" ? "جارٍ الإغلاق…" : "إغلاق اليوم"}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-ink/10 p-3">
            <p className="text-xs font-bold">إعادة فتح اليوم</p>
            <p className="mt-1 text-[10px] leading-relaxed text-ink/40">
              متاحة فقط لمن يملك صلاحية التسوية المالية، وتُسجَّل في سجل التدقيق مع السبب.
            </p>
            {closing ? (
              <div className="mt-2 space-y-1 text-[10px] text-ink/45">
                <p>أُغلق في: {new Date(closing.closedAt).toLocaleString("ar-EG-u-nu-latn")}</p>
                {closing.reopenedAt ? (
                  <p>أُعيد فتحه في: {new Date(closing.reopenedAt).toLocaleString("ar-EG-u-nu-latn")}</p>
                ) : null}
                {closing.note ? <p>ملاحظة: {closing.note}</p> : null}
              </div>
            ) : (
              <p className="mt-2 text-[10px] text-ink/40">لم يُغلق هذا اليوم بعد.</p>
            )}
            <div className="mt-2 flex items-end">
              <button
                type="button"
                disabled={busy !== null || !isClosed || !canReopen}
                onClick={() => submit("reopen")}
                className={clsx("btn-ghost btn-sm", (!isClosed || !canReopen) && "opacity-50")}
              >
                <RotateCcw className="h-4 w-4" />
                {busy === "reopen" ? "جارٍ الفتح…" : "إعادة فتح اليوم"}
              </button>
            </div>
            {!canReopen ? (
              <p className="mt-1.5 text-[10px] text-ink/35">تحتاج صلاحية «تسوية مالية» لإعادة الفتح.</p>
            ) : null}
          </div>
        </div>
      </SectionCard>

      <SectionCard title="ملخص اليوم لحظة الإغلاق" subtitle="هذه الأرقام تُحفظ كما هي في لقطة الإغلاق.">
        <div className="grid gap-2 text-[11px] sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: "المبيعات النقدية", value: summary.cashSalesMinor },
            { label: "المبيعات الإلكترونية", value: summary.salesMinor - summary.cashSalesMinor },
            { label: "المرتجعات", value: summary.refundsMinor },
            { label: "الإيداعات النقدية", value: summary.cashDepositsMinor },
            { label: "السحوبات النقدية", value: summary.cashWithdrawalsMinor },
            { label: "المصروفات الإلكترونية", value: summary.electronicExpensesMinor }
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between rounded-xl bg-toum/70 px-3 py-2">
              <span className="text-ink/50">{row.label}</span>
              <span className="font-bold tabular-nums">{moneyWithCurrency(row.value)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-ink/10 px-3 py-2 text-[10px] leading-relaxed text-ink/45">
          <Wallet className="h-3.5 w-3.5 shrink-0" />
          إغلاق اليوم لا يصفّر الصندوق ولا يغيّر رصيد الافتتاح — هو حماية محاسبية لليوم فقط.
        </div>
      </SectionCard>
    </div>
  );
}
