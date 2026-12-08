"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  Banknote,
  Bell,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  Trash2,
  Truck,
  UserRound
} from "lucide-react";
import type { CashierOrderDetail, EditableLine } from "@/modules/billing/types";
import type { CategoryView } from "@/modules/catalog/types";
import { editableSignature, toEditableLines } from "@/modules/billing/editable";
import { finalTotalMinor, isDiscountValid } from "@/lib/tables";
import { formatTime, fromMinor, money, moneyWithCurrency, num, toMinor } from "@/lib/money";
import { QtyStepper, Sheet, StatusPill } from "@/components/ui";
import { AddItemDialog } from "@/components/cashier/AddItemDialog";

type PaymentMethodOption = { key: string; name: string; isCash: boolean };
type PaymentLine = { methodKey: string; amount: string };

function parsePaymentAmount(value: string): number {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? toMinor(parsed) : 0;
}

export function OrderEditor({
  detail,
  menu,
  onRefresh,
  notify
}: {
  detail: CashierOrderDetail;
  menu: CategoryView[];
  onRefresh: () => Promise<void>;
  notify: (message: string, tone?: "ok" | "error") => void;
}) {
  const [lines, setLines] = useState<EditableLine[]>(() => toEditableLines(detail));
  const [note, setNote] = useState(detail.invoice?.note ?? detail.order.note ?? "");
  const [discountInput, setDiscountInput] = useState(() =>
    fromMinor(detail.invoice?.discountMinor ?? 0).toString()
  );
  const [baseline, setBaseline] = useState(() =>
    editableSignature(
      toEditableLines(detail),
      detail.invoice?.note ?? detail.order.note ?? "",
      detail.invoice?.discountMinor ?? 0
    )
  );
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<"confirm" | "deliver" | "pay" | "additions" | null>(null);
  const [dialog, setDialog] = useState<"confirm" | "deliver" | "pay" | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>([]);
  const [payLines, setPayLines] = useState<PaymentLine[]>([]);
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locked = detail.invoice?.lockedAt != null || detail.order.status === "PAID";
  const isPending = detail.order.status === "PENDING_CONFIRMATION";
  const isPaid = detail.order.status === "PAID";
  const hasPendingAdditions = detail.order.pendingAdditionCount > 0;

  useEffect(() => {
    const nextLines = toEditableLines(detail);
    const nextNote = detail.invoice?.note ?? detail.order.note ?? "";
    const nextDiscount = detail.invoice?.discountMinor ?? 0;
    setLines(nextLines);
    setNote(nextNote);
    setDiscountInput(fromMinor(nextDiscount).toString());
    setBaseline(editableSignature(nextLines, nextNote, nextDiscount));
    setEditingNote(null);
    setError(null);
  }, [detail.order.id, detail.order.status, detail.order.pendingAdditionCount, detail.invoice?.version]);

  useEffect(() => {
    let active = true;
    fetch("/api/finance/payment-methods")
      .then((response) => response.json())
      .then((payload: { ok?: boolean; data?: PaymentMethodOption[] }) => {
        if (!active || !payload?.data?.length) return;
        setPaymentMethods(
          payload.data.map((method) => ({
            key: method.key,
            name: method.name,
            isCash: method.isCash
          }))
        );
      })
      .catch(() => {
        // تبقى القائمة الافتراضية متاحة عند تعذّر تحميل الوسائل
      });
    return () => {
      active = false;
    };
  }, []);

  const defaultMethodKey =
    paymentMethods.find((method) => method.isCash)?.key ?? paymentMethods[0]?.key ?? "CASH";

  const subtotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0),
    [lines]
  );
  const discountMinor = useMemo(() => {
    const value = Number(discountInput.replace(",", "."));
    return Number.isFinite(value) ? toMinor(Math.max(0, value)) : 0;
  }, [discountInput]);
  const discountInvalid = !isDiscountValid(subtotal, discountMinor);
  const currentSignature = editableSignature(lines, note, discountMinor);
  const dirty = !locked && currentSignature !== baseline;
  const finalTotal = finalTotalMinor(subtotal, discountMinor);
  const paidTotalMinor = payLines.reduce(
    (sum, line) => sum + parsePaymentAmount(line.amount),
    0
  );
  const remainingMinor = finalTotal - paidTotalMinor;
  const edited =
    (detail.invoice?.version ?? 1) > 1 ||
    lines.some((line) => line.source === "CASHIER_ADDED" || line.source === "CUSTOMER_ADDED") ||
    detail.order.note !== (detail.invoice?.note ?? null);

  function updateQuantity(key: string, quantity: number) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, quantity } : line))
    );
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key));
  }

  function saveLineNote(key: string) {
    setLines((current) =>
      current.map((line) =>
        line.key === key ? { ...line, note: noteDraft.trim().slice(0, 200) } : line
      )
    );
    setEditingNote(null);
  }

  function addLine(line: EditableLine) {
    setLines((current) => {
      const existing = current.find(
        (entry) =>
          entry.menuItemId === line.menuItemId &&
          entry.note === line.note &&
          entry.options.map((o) => o.optionId).sort().join(",") ===
            line.options.map((o) => o.optionId).sort().join(",")
      );
      if (existing) {
        return current.map((entry) =>
          entry.key === existing.key
            ? { ...entry, quantity: Math.min(50, entry.quantity + line.quantity) }
            : entry
        );
      }
      return [...current, line];
    });
    notify(`أُضيف ${line.name} إلى الفاتورة`);
  }

  async function persist() {
    if (discountInvalid) {
      const message = "قيمة الخصم أكبر من المجموع الفرعي";
      setError(message);
      notify(message, "error");
      return false;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/cashier/orders/${detail.order.id}/invoice`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          note,
          discountMinor,
          items: lines.map((line) => ({
            menuItemId: line.menuItemId,
            quantity: line.quantity,
            optionIds: line.options
              .map((option) => option.optionId)
              .filter((id): id is string => !!id),
            note: line.note || undefined,
            source: line.source
          }))
        })
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر حفظ التعديلات");
      await onRefresh();
      notify("تم حفظ تعديلات الفاتورة");
      return true;
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "تعذّر حفظ التعديلات";
      setError(message);
      notify(message, "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function confirmOrder() {
    if (busy) return;
    setBusy("confirm");
    setError(null);
    try {
      if (dirty) {
        const saved = await persist();
        if (!saved) return;
      }
      const response = await fetch(`/api/cashier/orders/${detail.order.id}/confirm`, {
        method: "POST"
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تأكيد الطلب");
      setDialog(null);
      await onRefresh();
      notify("تم تأكيد الطلب واعتماد الفاتورة — جاهزة للطباعة");
    } catch (confirmError) {
      const message = confirmError instanceof Error ? confirmError.message : "تعذّر تأكيد الطلب";
      setError(message);
      notify(message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function deliver() {
    if (busy) return;
    setBusy("deliver");
    setError(null);
    try {
      const response = await fetch(`/api/cashier/orders/${detail.order.id}/deliver`, {
        method: "POST"
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تسليم الطلب");
      setDialog(null);
      await onRefresh();
      notify("تم تسجيل تسليم الطلب");
    } catch (deliverError) {
      const message = deliverError instanceof Error ? deliverError.message : "تعذّر تسليم الطلب";
      setError(message);
      notify(message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function confirmAdditionsAction() {
    if (busy) return;
    setBusy("additions");
    setError(null);
    try {
      const response = await fetch(`/api/cashier/orders/${detail.order.id}/additions`, {
        method: "POST"
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تأكيد الإضافات");
      await onRefresh();
      notify("تم تأكيد إضافات الزبون");
    } catch (additionsError) {
      const message =
        additionsError instanceof Error ? additionsError.message : "تعذّر تأكيد الإضافات";
      setError(message);
      notify(message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function payOrder() {
    if (busy) return;
    if (discountInvalid) {
      const message = "قيمة الخصم أكبر من المجموع الفرعي";
      setError(message);
      notify(message, "error");
      return;
    }
    const payments = payLines
      .map((line) => ({ method: line.methodKey, amountMinor: parsePaymentAmount(line.amount) }))
      .filter((line) => line.amountMinor > 0);
    if (payments.length === 0) {
      const message = "أضف دفعة واحدة على الأقل";
      setError(message);
      notify(message, "error");
      return;
    }
    const uniqueMethods = new Set(payments.map((payment) => payment.method));
    if (uniqueMethods.size !== payments.length) {
      const message = "لا يمكن تكرار وسيلة الدفع نفسها في الفاتورة";
      setError(message);
      notify(message, "error");
      return;
    }
    const paymentsTotal = payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
    if (paymentsTotal !== finalTotal) {
      const message =
        paymentsTotal < finalTotal
          ? `المبلغ المتبقي غير مسدد: ${moneyWithCurrency(finalTotal - paymentsTotal)}`
          : `المبلغ المدفوع يتجاوز المطلوب: ${moneyWithCurrency(paymentsTotal - finalTotal)}`;
      setError(message);
      notify(message, "error");
      return;
    }
    setBusy("pay");
    setError(null);
    try {
      if (dirty) {
        const saved = await persist();
        if (!saved) return;
      }
      const response = await fetch(`/api/cashier/orders/${detail.order.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payments, discountMinor })
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تسجيل الدفع");
      setDialog(null);
      setPayLines([]);
      await onRefresh();
      notify("تم تسجيل الدفع وقفل الفاتورة نهائياً");
    } catch (payError) {
      const message = payError instanceof Error ? payError.message : "تعذّر تسجيل الدفع";
      setError(message);
      notify(message, "error");
    } finally {
      setBusy(null);
    }
  }

  function openPayDialog() {
    setPayLines([{ methodKey: defaultMethodKey, amount: fromMinor(finalTotal).toFixed(2) }]);
    setDialog("pay");
  }

  function printReceipt() {
    window.open(`/cashier/orders/${detail.order.id}/receipt`, "_blank", "noopener");
  }

  return (
    <div className="surface overflow-hidden bg-white/85">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-ink text-toum">
            <span className="text-center leading-none">
              <span className="block text-[9px] text-toum/45">طلب</span>
              <span className="font-display text-xl tabular-nums">{num(detail.order.orderNumber)}</span>
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl">
                {detail.order.channel === "DELIVERY"
                  ? "طلب توصيل (دليفري)"
                  : detail.order.tableNumber != null
                    ? `طاولة ${num(detail.order.tableNumber)}`
                    : "بدون طاولة"}
              </h2>
              <StatusPill status={detail.order.status} />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink/45">
              <span className="inline-flex items-center gap-1">
                <Clock3 className="h-3 w-3" /> {formatTime(detail.order.createdAt)}
              </span>
              {detail.order.confirmedAt ? (
                <span className="inline-flex items-center gap-1 text-parsley">
                  <CheckCircle2 className="h-3 w-3" /> اعتُمد {formatTime(detail.order.confirmedAt)}
                </span>
              ) : null}
              {detail.order.deliveredAt ? (
                <span className="inline-flex items-center gap-1">
                  <Truck className="h-3 w-3" /> سُلّم {formatTime(detail.order.deliveredAt)}
                </span>
              ) : null}
              {detail.order.paidAt ? (
                <span className="inline-flex items-center gap-1 text-sumac">
                  <Banknote className="h-3 w-3" /> دُفع {formatTime(detail.order.paidAt)}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {detail.invoice?.status === "ISSUED" ? (
            <button type="button" onClick={printReceipt} className="btn-ghost btn-sm">
              <Printer className="h-3.5 w-3.5" /> طباعة
            </button>
          ) : null}
          {locked ? (
            <span className="chip border-parsley/30 bg-parsley/10 text-parsley">
              <Lock className="h-3 w-3" /> فاتورة مقفلة
            </span>
          ) : dirty ? (
            <span className="chip border-saffron/40 bg-saffron/15 text-[#8a5a05]">
              <AlertTriangle className="h-3 w-3" /> تعديلات غير محفوظة
            </span>
          ) : (
            <span className="chip">
              <Pencil className="h-3 w-3" /> قابل للتعديل
            </span>
          )}
        </div>
      </div>

      <div className="px-5 py-4">
        {detail.order.channel === "DELIVERY" ? (
          <div className="mb-3 rounded-xl border border-ink/12 bg-toum/60 p-3 text-xs">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                <Truck className="h-4 w-4 text-sumac" /> بيانات التوصيل
              </span>
              {detail.order.paymentStatus === "PAID" ? (
                <span className="rounded-full bg-parsley/15 px-2 py-0.5 text-[10px] font-bold text-parsley">
                  مدفوع عبر {detail.order.paymentProvider === "JAWWAL_PAY" ? "جوّال باي" : "الدفع الإلكتروني"}
                </span>
              ) : null}
            </div>
            <div className="grid gap-1.5 text-ink/75 sm:grid-cols-2">
              <div className="flex items-center gap-1.5">
                <UserRound className="h-3.5 w-3.5 text-ink/40" />
                <span>المستلم: <strong>{detail.order.deliveryName ?? "—"}</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-ink/40" />
                <span dir="ltr">{detail.order.deliveryPhone ?? "—"}</span>
              </div>
              <div className="flex items-start gap-1.5 sm:col-span-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 text-ink/40" />
                <span>العنوان: {detail.order.deliveryAddress ?? "—"}</span>
              </div>
              {detail.order.driverName ? (
                <div className="flex items-center gap-1.5 sm:col-span-2 text-parsley">
                  <Truck className="h-3.5 w-3.5" />
                  <span>عامل الدليفري: <strong>{detail.order.driverName}</strong></span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {detail.order.note ? (
          <div className="mb-3 rounded-xl border border-saffron/25 bg-saffron/10 px-3 py-2 text-xs text-ink/70">
            <span className="font-bold">ملاحظة الزبون: </span>
            {detail.order.note}
          </div>
        ) : null}

        {hasPendingAdditions ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sumac/30 bg-sumac/10 px-3 py-2.5 text-xs text-sumac">
            <span className="inline-flex items-center gap-2 font-bold">
              <Bell className="h-4 w-4" />
              أضاف الزبون {num(detail.order.pendingAdditionCount)} أصناف جديدة بانتظار تأكيدك
            </span>
            <button
              type="button"
              onClick={confirmAdditionsAction}
              disabled={busy !== null}
              className="btn-ink btn-sm"
            >
              {busy === "additions" ? "جارٍ التأكيد…" : "تأكيد الإضافات"}
            </button>
          </div>
        ) : null}

        {locked ? (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-sumac/10 px-3 py-2 text-[11px] text-sumac">
            <Lock className="h-3.5 w-3.5" />
            تم دفع هذه الفاتورة وقفلها نهائياً.
            {detail.order.paidByName ? (
              <span className="inline-flex items-center gap-1 text-ink/45">
                <UserRound className="h-3 w-3" /> {detail.order.paidByName}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-between border-b border-ink/10 pb-2">
          <h3 className="inline-flex items-center gap-1.5 text-sm font-bold">
            <FileText className="h-4 w-4 text-sumac" /> بنود الفاتورة
            <span className="text-[10px] font-normal text-ink/35">
              ({num(lines.length)})
            </span>
          </h3>
          {!locked ? (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-saffron/15 px-2.5 py-1.5 text-[11px] font-bold text-ink transition hover:bg-saffron/30"
            >
              <Plus className="h-3.5 w-3.5" /> إضافة صنف
            </button>
          ) : null}
        </div>

        <ul className="divide-y divide-ink/6">
          {lines.map((line, index) => (
            <li key={line.key} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-2.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-toum text-[10px] font-bold text-ink/50 tabular-nums">
                    {num(index + 1)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold">
                      {line.name}
                      {line.source === "CASHIER_ADDED" ? (
                        <span className="mr-2 rounded-full bg-sumac/10 px-1.5 py-0.5 align-middle text-[9px] font-semibold text-sumac">
                          أضافه الكاشير
                        </span>
                      ) : line.source === "CUSTOMER_ADDED" ? (
                        <span className="mr-2 rounded-full bg-saffron/20 px-1.5 py-0.5 align-middle text-[9px] font-semibold text-[#8a5a05]">
                          إضافة من الزبون
                        </span>
                      ) : null}
                    </p>
                    {line.options.length > 0 ? (
                      <p className="mt-0.5 text-[11px] text-ink/45">
                        {line.options.map((option) => option.name).join(" · ")}
                      </p>
                    ) : null}
                    {line.note && editingNote !== line.key ? (
                      <p className="mt-1 text-[11px] text-sumac">«{line.note}»</p>
                    ) : null}
                    {editingNote === line.key ? (
                      <div className="mt-2 flex gap-1.5">
                        <input
                          autoFocus
                          value={noteDraft}
                          onChange={(event) => setNoteDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") saveLineNote(line.key);
                            if (event.key === "Escape") setEditingNote(null);
                          }}
                          maxLength={200}
                          placeholder="ملاحظة على الصنف…"
                          className="field px-2 py-1.5 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => saveLineNote(line.key)}
                          className="btn-ink btn-sm"
                        >
                          حفظ
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums">
                  {money(line.unitPriceMinor * line.quantity)}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pr-8">
                <div className="flex items-center gap-2 text-[10px] text-ink/40">
                  <span className="tabular-nums">الوحدة {moneyWithCurrency(line.unitPriceMinor)}</span>
                  {!locked ? (
                    <QtyStepper
                      size="sm"
                      value={line.quantity}
                      onChange={(quantity) => updateQuantity(line.key, quantity)}
                    />
                  ) : (
                    <span className="rounded-lg bg-toum px-2 py-1 font-bold text-ink/60">
                      × {num(line.quantity)}
                    </span>
                  )}
                </div>
                {!locked ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNote(line.key);
                        setNoteDraft(line.note);
                      }}
                      aria-label="ملاحظة الصنف"
                      className="grid h-7 w-7 place-items-center rounded-lg text-ink/35 transition hover:bg-ink/5 hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeLine(line.key)}
                      aria-label={`حذف ${line.name}`}
                      className="grid h-7 w-7 place-items-center rounded-lg text-ink/35 transition hover:bg-sumac/10 hover:text-sumac"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>

        {lines.length === 0 ? (
          <div className="py-8 text-center text-xs text-ink/40">
            لا توجد بنود — أضف صنفاً أو أعد تحميل الطلب.
          </div>
        ) : null}

        <div className="mt-3">
          <label htmlFor="invoice-note" className="mb-1.5 block text-xs font-bold">
            ملاحظة الفاتورة
          </label>
          <textarea
            id="invoice-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            maxLength={500}
            disabled={locked}
            placeholder="ملاحظة عامة تظهر على الفاتورة المطبوعة…"
            className="field resize-none text-xs disabled:opacity-60"
          />
        </div>

        <div className="mt-4 rounded-2xl border border-ink/10 bg-toum/60 p-4">
          <div className="flex items-center justify-between text-xs text-ink/55">
            <span>المجموع الفرعي</span>
            <span className="tabular-nums">{moneyWithCurrency(subtotal)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className={clsx("shrink-0", discountMinor > 0 ? "text-sumac" : "text-ink/55")}>
              الخصم
            </span>
            {locked ? (
              <span className={clsx("tabular-nums", discountMinor > 0 ? "text-sumac" : "text-ink/40")}>
                {discountMinor > 0 ? `− ${moneyWithCurrency(discountMinor)}` : "بدون خصم"}
              </span>
            ) : (
              <div className="flex items-center gap-1.5">
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={discountInput}
                    onChange={(event) =>
                      setDiscountInput(event.target.value.replace(/[^\d.,]/g, "").slice(0, 9))
                    }
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label="قيمة الخصم بالشيكل"
                    className={clsx(
                      "field w-24 py-1.5 pl-7 text-left text-xs tabular-nums",
                      discountInvalid && "border-sumac text-sumac"
                    )}
                  />
                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-ink/35">
                    ₪
                  </span>
                </div>
                {[0, 5, 10].map((percent) => (
                  <button
                    key={percent}
                    type="button"
                    onClick={() =>
                      setDiscountInput(
                        percent === 0 ? "0" : fromMinor(Math.round((subtotal * percent) / 100)).toString()
                      )
                    }
                    className="rounded-lg border border-ink/12 px-2 py-1.5 text-[10px] font-semibold text-ink/55 transition hover:border-ink/30 hover:text-ink"
                  >
                    {percent === 0 ? "مسح" : `${num(percent)}%`}
                  </button>
                ))}
              </div>
            )}
          </div>
          {discountInvalid ? (
            <p className="mt-1 text-[10px] font-semibold text-sumac">
              قيمة الخصم أكبر من المجموع الفرعي — عدّلها للمتابعة.
            </p>
          ) : null}
          <div className="mt-2 flex items-end justify-between border-t border-dashed border-ink/15 pt-3">
            <div>
              <p className="text-sm font-bold">الإجمالي النهائي</p>
              <p className="text-[10px] text-ink/40">شامل ضريبة القيمة المضافة</p>
            </div>
            <p className="font-display text-3xl tabular-nums text-ink">
              {moneyWithCurrency(finalTotal)}
            </p>
          </div>
        </div>

        {edited ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowOriginal((value) => !value)}
              className="flex w-full items-center justify-between rounded-xl border border-ink/10 bg-white/50 px-3 py-2 text-[11px] font-semibold text-ink/60 transition hover:bg-white"
            >
              <span>عرض طلب الزبون الأصلي (محفوظ ولا يتغيّر)</span>
              <ChevronDown
                className={clsx("h-3.5 w-3.5 transition", showOriginal && "rotate-180")}
              />
            </button>
            {showOriginal ? (
              <ul className="mt-2 space-y-1.5 rounded-xl bg-ink/4 px-3 py-2 text-[11px] text-ink/55">
                {detail.originalItems.map((item) => (
                  <li key={item.id} className="flex justify-between gap-2">
                    <span>
                      ×{num(item.quantity)} {item.name}
                      {item.options.length ? (
                        <span className="text-ink/35">
                          {" "}
                          — {item.options.map((option) => option.name).join(" · ")}
                        </span>
                      ) : null}
                    </span>
                    <span className="tabular-nums">{money(item.lineTotalMinor)}</span>
                  </li>
                ))}
                {detail.order.note ? (
                  <li className="border-t border-ink/10 pt-1.5 text-ink/40">
                    ملاحظة: {detail.order.note}
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className="mt-3 rounded-xl bg-sumac/10 px-3 py-2 text-xs font-semibold text-sumac">
            {error}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-4">
          <p className="text-[10px] text-ink/35">
            {locked
              ? "الفاتورة المعتمدة محفوظة في سجل التدقيق."
              : "كل تعديل يُسجَّل باسمك ووقته في سجل الفاتورة."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {!locked ? (
              <button
                type="button"
                onClick={persist}
                disabled={!dirty || saving || busy !== null || discountInvalid}
                className="btn-ghost btn-sm"
              >
                {saving ? "جارٍ الحفظ…" : "حفظ التعديلات"}
              </button>
            ) : null}

            {isPending ? (
              <button
                type="button"
                onClick={() => setDialog("confirm")}
                disabled={saving || busy !== null || lines.length === 0 || discountInvalid}
                className="btn-saffron btn-sm"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> تأكيد الطلب
              </button>
            ) : isPaid ? (
              <>
                <button type="button" onClick={printReceipt} className="btn-ghost btn-sm">
                  <Printer className="h-3.5 w-3.5" /> إعادة طباعة
                </button>
                <span className="chip border-sumac/30 bg-sumac/10 text-sumac">
                  <Banknote className="h-3 w-3" /> تم الدفع
                </span>
              </>
            ) : (
              <>
                <button type="button" onClick={printReceipt} className="btn-ghost btn-sm">
                  <Printer className="h-3.5 w-3.5" /> طباعة الفاتورة
                </button>
                {detail.order.status === "CONFIRMED" && detail.order.channel !== "DELIVERY" ? (
                  <button
                    type="button"
                    onClick={() => setDialog("deliver")}
                    disabled={busy !== null}
                    className="btn-ghost btn-sm"
                  >
                    <Truck className="h-3.5 w-3.5" /> تسليم الطلب
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={openPayDialog}
                  disabled={saving || busy !== null || hasPendingAdditions || discountInvalid}
                  title={hasPendingAdditions ? "أكّد إضافات الزبون قبل الدفع" : undefined}
                  className="btn-saffron btn-sm"
                >
                  <Banknote className="h-3.5 w-3.5" /> تم الدفع
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <AddItemDialog
        open={addOpen}
        menu={menu}
        onClose={() => setAddOpen(false)}
        onAdd={addLine}
      />

      <Sheet
        open={dialog === "confirm"}
        onClose={() => setDialog(null)}
        title="تأكيد الطلب واعتماد الفاتورة"
        subtitle="خطوة نهائية — راجع الإجمالي قبل المتابعة"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setDialog(null)} className="btn-ghost flex-1">
              رجوع
            </button>
            <button
              type="button"
              onClick={confirmOrder}
              disabled={busy !== null}
              className="btn-saffron flex-1"
            >
              {busy === "confirm" ? "جارٍ الاعتماد…" : "تأكيد نهائي"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 px-5 py-5">
          <div className="flex items-center justify-between rounded-2xl bg-ink px-4 py-3 text-toum">
            <span className="text-xs text-toum/55">الإجمالي المعتمد</span>
            <span className="font-display text-2xl text-saffron tabular-nums">
              {moneyWithCurrency(finalTotal)}
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-saffron/10 px-3 py-2.5 text-[11px] leading-relaxed text-ink/65">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-saffron" />
            بعد التأكيد تُعتمد الفاتورة وتُجهَّز للطباعة، وتبقى مفتوحة لإضافة أصناف منك أو من الزبون حتى يتم الدفع.
          </div>
          {dirty ? (
            <p className="text-[11px] text-ink/45">
              سيتم حفظ التعديلات غير المحفوظة تلقائياً قبل الاعتماد.
            </p>
          ) : null}
        </div>
      </Sheet>

      <Sheet
        open={dialog === "deliver"}
        onClose={() => setDialog(null)}
        title="تسجيل تسليم الطلب"
        subtitle={
          detail.order.channel === "DELIVERY"
            ? `طلب رقم ${num(detail.order.orderNumber)} · توصيل`
            : `طلب رقم ${num(detail.order.orderNumber)} · طاولة ${num(detail.order.tableNumber ?? 0)}`
        }
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setDialog(null)} className="btn-ghost flex-1">
              رجوع
            </button>
            <button
              type="button"
              onClick={deliver}
              disabled={busy !== null}
              className="btn-saffron flex-1"
            >
              {busy === "deliver" ? "جارٍ التسليم…" : "تأكيد التسليم"}
            </button>
          </div>
        }
      >
        <div className="px-5 py-5 text-sm text-ink/60">
          هل تم تسليم الطلب للزبون؟ سيتم تسجيل وقت التسليم واسمك، وتغيير حالة الطلب إلى
          «تم التسليم».
        </div>
      </Sheet>

      <Sheet
        open={dialog === "pay"}
        onClose={() => setDialog(null)}
        title="تسجيل الدفع وقفل الفاتورة"
        subtitle={
          detail.order.channel === "DELIVERY"
            ? `طلب رقم ${num(detail.order.orderNumber)} · توصيل`
            : `طلب رقم ${num(detail.order.orderNumber)} · طاولة ${num(detail.order.tableNumber ?? 0)}`
        }
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setDialog(null)} className="btn-ghost flex-1">
              رجوع
            </button>
            <button
              type="button"
              onClick={payOrder}
              disabled={busy !== null || discountInvalid || remainingMinor !== 0}
              className="btn-saffron flex-1"
            >
              {busy === "pay" ? "جارٍ التسجيل…" : "تأكيد الدفع"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 px-5 py-5">
          <div className="rounded-2xl bg-ink px-4 py-3 text-toum">
            <div className="flex items-center justify-between text-[11px] text-toum/55">
              <span>المجموع الفرعي</span>
              <span className="tabular-nums">{moneyWithCurrency(subtotal)}</span>
            </div>
            {discountMinor > 0 ? (
              <div className="mt-1 flex items-center justify-between text-[11px] text-saffron">
                <span>الخصم</span>
                <span className="tabular-nums">− {moneyWithCurrency(discountMinor)}</span>
              </div>
            ) : null}
            <div className="mt-2 flex items-center justify-between border-t border-toum/10 pt-2">
              <span className="text-xs text-toum/55">المبلغ المطلوب</span>
              <span className="font-display text-2xl text-saffron tabular-nums">
                {moneyWithCurrency(finalTotal)}
              </span>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold">الدفع (يمكن تقسيمه على أكثر من وسيلة)</p>
              <button
                type="button"
                onClick={() =>
                  setPayLines((current) => [
                    ...current,
                    {
                      methodKey:
                        paymentMethods.find(
                          (method) => !current.some((line) => line.methodKey === method.key)
                        )?.key ?? defaultMethodKey,
                      amount: ""
                    }
                  ])
                }
                disabled={payLines.length >= Math.max(1, paymentMethods.length)}
                className="chip text-[10px] disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> إضافة دفعة
              </button>
            </div>
            <div className="space-y-2">
              {payLines.map((line, index) => (
                <div key={index} className="flex items-center gap-2">
                  <select
                    value={line.methodKey}
                    onChange={(event) =>
                      setPayLines((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, methodKey: event.target.value } : item
                        )
                      )
                    }
                    className="field flex-1 py-2 text-xs"
                  >
                    {paymentMethods.length === 0 ? <option value="CASH">نقدي</option> : null}
                    {paymentMethods.map((method) => (
                      <option
                        key={method.key}
                        value={method.key}
                        disabled={payLines.some(
                          (item, itemIndex) => itemIndex !== index && item.methodKey === method.key
                        )}
                      >
                        {method.name}
                        {method.isCash ? " (نقدي)" : ""}
                      </option>
                    ))}
                  </select>
                  <input
                    value={line.amount}
                    onChange={(event) =>
                      setPayLines((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, amount: event.target.value } : item
                        )
                      )
                    }
                    inputMode="decimal"
                    placeholder="0.00"
                    className="field w-28 py-2 text-left text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPayLines((current) =>
                        current.length === 1
                          ? current
                          : current.filter((_, itemIndex) => itemIndex !== index)
                      )
                    }
                    disabled={payLines.length === 1}
                    aria-label="حذف الدفعة"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-ink/10 text-ink/40 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between rounded-xl bg-toum/70 px-3 py-2 text-[11px]">
              <span className="text-ink/50">المتبقي من المبلغ المطلوب</span>
              <span
                className={remainingMinor === 0 ? "font-bold text-parsley" : "font-bold text-sumac"}
              >
                {remainingMinor === 0 ? "مطابق تماماً" : moneyWithCurrency(Math.abs(remainingMinor))}
              </span>
            </div>
            {remainingMinor !== 0 && payLines.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setPayLines((current) =>
                    current.map((line, index) =>
                      index === current.length - 1
                        ? {
                            ...line,
                            amount: fromMinor(
                              Math.max(0, parsePaymentAmount(line.amount) + remainingMinor)
                            ).toFixed(2)
                          }
                        : line
                    )
                  )
                }
                className="mt-1 text-[10px] font-semibold text-sumac hover:underline"
              >
                تعيين المتبقي على آخر دفعة
              </button>
            ) : null}
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-sumac/10 px-3 py-2.5 text-[11px] leading-relaxed text-sumac">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            بعد تسجيل الدفع تُقفل الفاتورة نهائياً ولا يمكن تعديلها أو إضافة أصناف إليها.
          </div>
        </div>
      </Sheet>
    </div>
  );
}
