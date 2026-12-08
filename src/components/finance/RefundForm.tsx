"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { SectionCard } from "@/components/finance/ui";

export function RefundForm() {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    const parsed = Number(orderNumber.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setError("أدخل رقم طلب صحيحاً");
      return;
    }
    if (!window.confirm(`تأكيد استرجاع كامل مبلغ الطلب رقم ${parsed}؟`)) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/finance/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: parsed, reason: reason.trim() || undefined })
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { orderNumber: number; refundedMinor: number; paymentsCount: number };
      };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تنفيذ الاسترجاع");
      setSuccess(
        `تم استرجاع الطلب رقم ${payload.data?.orderNumber ?? parsed} عبر ${payload.data?.paymentsCount ?? 0} دفعة أصلية.`
      );
      setOrderNumber("");
      setReason("");
      router.refresh();
    } catch (refundError) {
      setError(refundError instanceof Error ? refundError.message : "تعذّر تنفيذ الاسترجاع");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      title="استرجاع طلب مدفوع"
      subtitle="يُنشئ حركة عكسية لكل دفعة أصلية حسب وسيلة دفعها — لا يُحذف أي سجل."
    >
      {error ? (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-sumac/25 bg-sumac/10 px-3 py-2 text-[11px] font-semibold text-sumac">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="mb-3 rounded-xl border border-parsley/30 bg-parsley/10 px-3 py-2 text-[11px] font-semibold text-parsley">
          {success}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
        <label className="block">
          <span className="label mb-1 block">رقم الطلب</span>
          <input
            value={orderNumber}
            onChange={(event) => setOrderNumber(event.target.value)}
            inputMode="numeric"
            className="field py-2 text-left text-xs tabular-nums"
          />
        </label>
        <label className="block">
          <span className="label mb-1 block">سبب الاسترجاع (اختياري)</span>
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            className="field py-2 text-xs"
          />
        </label>
        <button type="button" onClick={submit} disabled={busy} className="btn-sumac btn-sm">
          <RotateCcw className="h-4 w-4" />
          {busy ? "جارٍ الاسترجاع…" : "استرجاع كامل"}
        </button>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-ink/40">
        الاسترجاع الكامل متاح للطلبات المدفوعة غير المسترجعة. المبالغ النقدية تعود من الصندوق، والإلكترونية تُسجَّل على وسيلة الدفع الأصلية.
      </p>
    </SectionCard>
  );
}
