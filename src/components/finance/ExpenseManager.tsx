"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Plus,
  ReceiptText,
  X
} from "lucide-react";
import type { ExpenseCategoryView, ExpenseView, FinanceMethodView } from "@/modules/finance/types";
import { EXPENSE_GROUP_LABEL, EXPENSE_STATUS_LABEL } from "@/lib/finance";
import { moneyWithCurrency, toMinor } from "@/lib/money";
import { Badge, EmptyState, SectionCard } from "@/components/finance/ui";

function parseAmount(value: string): number | null {
  const clean = value.trim();
  if (!clean) return null;
  const parsed = Number(clean.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return toMinor(parsed);
}

function statusTone(status: string): "positive" | "negative" | "warning" | "muted" {
  if (status === "APPROVED") return "positive";
  if (status === "REJECTED" || status === "CANCELLED") return "negative";
  if (status === "PENDING") return "warning";
  return "muted";
}

export function ExpenseManager({
  categories,
  methods,
  expenses,
  totalMinor,
  canApprove,
  autoApprove,
  defaultDate
}: {
  categories: ExpenseCategoryView[];
  methods: FinanceMethodView[];
  expenses: ExpenseView[];
  totalMinor: number;
  canApprove: boolean;
  autoApprove: boolean;
  defaultDate: string;
}) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(defaultDate);
  const [vendor, setVendor] = useState("");
  const [paymentMethodKey, setPaymentMethodKey] = useState(
    methods.find((method) => method.isCash)?.key ?? methods[0]?.key ?? "CASH"
  );
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, ExpenseCategoryView[]>();
    for (const category of categories) {
      const list = map.get(category.group) ?? [];
      list.push(category);
      map.set(category.group, list);
    }
    return [...map.entries()];
  }, [categories]);

  async function submitExpense() {
    if (busy) return;
    const amountMinor = parseAmount(amount);
    if (!description.trim() || description.trim().length < 2) {
      setError("وصف المصروف مطلوب");
      return;
    }
    if (!categoryId) {
      setError("اختر تصنيف المصروف");
      return;
    }
    if (!amountMinor) {
      setError("أدخل مبلغاً صحيحاً أكبر من صفر");
      return;
    }
    setBusy("create");
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/finance/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          categoryId,
          amountMinor,
          expenseDate: expenseDate || undefined,
          vendor: vendor.trim() || null,
          paymentMethodKey,
          notes: notes.trim() || null,
          idempotencyKey: `expense:ui:${crypto.randomUUID()}`
        })
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تسجيل المصروف");
      setDescription("");
      setAmount("");
      setVendor("");
      setNotes("");
      setSuccess(
        autoApprove
          ? "تم تسجيل المصروف واعتماده وخصمه من الحركات المالية."
          : "تم تسجيل المصروف بانتظار الاعتماد."
      );
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "تعذّر تسجيل المصروف");
    } finally {
      setBusy(null);
    }
  }

  async function runAction(id: string, action: "approve" | "reject" | "cancel") {
    if (busy) return;
    let reason: string | undefined;
    if (action !== "approve") {
      const input = window.prompt(
        action === "reject" ? "سبب رفض المصروف (اختياري)" : "سبب إلغاء المصروف (اختياري)",
        ""
      );
      if (input === null) return;
      reason = input.trim() || undefined;
    }
    setBusy(`${action}:${id}`);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/finance/expenses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason })
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تنفيذ العملية");
      setSuccess(
        action === "approve"
          ? "تم اعتماد المصروف وتسجيله في السجل المالي."
          : action === "reject"
            ? "تم رفض المصروف."
            : "تم إلغاء المصروف وتسجيل حركة عكسية."
      );
      router.refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "تعذّر تنفيذ العملية");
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

      <SectionCard
        title="تسجيل مصروف جديد"
        subtitle={
          autoApprove
            ? "يُعتمد المصروف تلقائياً ويُخصم من الصندوق النقدي فوراً إن كان نقدياً."
            : "يبقى المصروف بانتظار اعتماد المدير قبل تأثيره على السجل المالي."
        }
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <label className="block md:col-span-2 xl:col-span-1">
            <span className="label mb-1 block">وصف المصروف</span>
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={300}
              placeholder="مثال: شراء لحوم من المورد"
              className="field py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="label mb-1 block">التصنيف</span>
            <select
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="field py-2 text-xs"
            >
              {grouped.map(([group, list]) => (
                <optgroup key={group} label={EXPENSE_GROUP_LABEL[group] ?? group}>
                  {list.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label mb-1 block">المبلغ (₪)</span>
            <input
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              className="field py-2 text-left text-xs tabular-nums"
            />
          </label>
          <label className="block">
            <span className="label mb-1 block">طريقة الدفع</span>
            <select
              value={paymentMethodKey}
              onChange={(event) => setPaymentMethodKey(event.target.value)}
              className="field py-2 text-xs"
            >
              {methods.map((method) => (
                <option key={method.id} value={method.key}>
                  {method.name} {method.isCash ? "(نقدي)" : "(إلكتروني)"}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label mb-1 block">تاريخ المصروف</span>
            <input
              type="date"
              value={expenseDate}
              onChange={(event) => setExpenseDate(event.target.value)}
              className="field py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="label mb-1 block">المورد (اختياري)</span>
            <input
              value={vendor}
              onChange={(event) => setVendor(event.target.value)}
              maxLength={160}
              className="field py-2 text-xs"
            />
          </label>
          <label className="block md:col-span-2">
            <span className="label mb-1 block">ملاحظات (اختياري)</span>
            <input
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={1000}
              className="field py-2 text-xs"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={submitExpense}
              disabled={busy !== null}
              className="btn-saffron btn-sm w-full"
            >
              <Plus className="h-4 w-4" />
              {busy === "create" ? "جارٍ التسجيل…" : "تسجيل المصروف"}
            </button>
          </div>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-ink/40">
          المصروفات النقدية تخفض رصيد الصندوق، أما المصروفات الإلكترونية فلا تؤثر على النقد. لا يمكن حذف المصروف نهائياً؛
          التصحيح يكون بالرفض أو الإلغاء مع حركة عكسية.
        </p>
      </SectionCard>

      <SectionCard
        title="سجل المصروفات"
        subtitle={`الإجمالي المعتمد للفترة المعروضة: ${moneyWithCurrency(totalMinor)}`}
        padded={false}
      >
        {expenses.length === 0 ? (
          <EmptyState
            title="لا توجد مصروفات مسجلة"
            hint="سجّل أول مصروف من النموذج أعلاه ليظهر هنا مع حالة الاعتماد."
          />
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[760px] text-right text-xs">
              <thead className="bg-ink/[0.03] text-[10px] text-ink/45">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">التاريخ</th>
                  <th className="px-4 py-2.5 font-semibold">الوصف</th>
                  <th className="px-4 py-2.5 font-semibold">التصنيف</th>
                  <th className="px-4 py-2.5 font-semibold">الدفع</th>
                  <th className="px-4 py-2.5 font-semibold">المبلغ</th>
                  <th className="px-4 py-2.5 font-semibold">الحالة</th>
                  <th className="px-4 py-2.5 font-semibold">المسجّل</th>
                  <th className="px-4 py-2.5 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => {
                  const actionable =
                    (expense.status === "PENDING" && canApprove) ||
                    (expense.status === "APPROVED" && canApprove);
                  return (
                    <tr key={expense.id} className="border-t border-ink/8 align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-ink/55 tabular-nums">
                        {expense.businessDate}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{expense.description}</p>
                        {expense.vendor ? (
                          <p className="mt-0.5 text-[10px] text-ink/40">المورد: {expense.vendor}</p>
                        ) : null}
                        {expense.cancelReason ? (
                          <p className="mt-0.5 text-[10px] text-sumac">السبب: {expense.cancelReason}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p>{expense.categoryName}</p>
                        <p className="mt-0.5 text-[10px] text-ink/40">
                          {EXPENSE_GROUP_LABEL[expense.categoryGroup] ?? expense.categoryGroup}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="chip text-[10px]">
                          {expense.paymentMethodName ?? "—"}
                          {expense.paymentMethodIsCash ? " · نقدي" : ""}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums">
                        {moneyWithCurrency(expense.amountMinor)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(expense.status)}>
                          {EXPENSE_STATUS_LABEL[expense.status] ?? expense.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-ink/55">{expense.actorName}</td>
                      <td className="px-4 py-3">
                        {actionable ? (
                          <div className="flex flex-wrap gap-1">
                            {expense.status === "PENDING" ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy !== null}
                                  onClick={() => runAction(expense.id, "approve")}
                                  className={clsx(
                                    "inline-flex items-center gap-1 rounded-lg border border-parsley/30 bg-parsley/10 px-2 py-1 text-[10px] font-bold text-parsley hover:bg-parsley/20",
                                    busy === `approve:${expense.id}` && "opacity-50"
                                  )}
                                >
                                  <Check className="h-3 w-3" /> اعتماد
                                </button>
                                <button
                                  type="button"
                                  disabled={busy !== null}
                                  onClick={() => runAction(expense.id, "reject")}
                                  className={clsx(
                                    "inline-flex items-center gap-1 rounded-lg border border-sumac/25 bg-sumac/10 px-2 py-1 text-[10px] font-bold text-sumac hover:bg-sumac/20",
                                    busy === `reject:${expense.id}` && "opacity-50"
                                  )}
                                >
                                  <X className="h-3 w-3" /> رفض
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => runAction(expense.id, "cancel")}
                                className={clsx(
                                  "inline-flex items-center gap-1 rounded-lg border border-sumac/25 bg-sumac/10 px-2 py-1 text-[10px] font-bold text-sumac hover:bg-sumac/20",
                                  busy === `cancel:${expense.id}` && "opacity-50"
                                )}
                              >
                                <X className="h-3 w-3" /> إلغاء
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-ink/30">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className="flex items-center gap-2 rounded-2xl border border-ink/10 bg-white/60 px-4 py-3 text-[10px] leading-relaxed text-ink/45">
        <ReceiptText className="h-3.5 w-3.5 shrink-0" />
        كل عملية اعتماد أو رفض أو إلغاء تُسجَّل في سجل التدقيق مع المستخدم والوقت. إلغاء مصروف معتمد ينشئ حركة عكسية ولا يحذف الأصل.
      </div>
    </div>
  );
}
