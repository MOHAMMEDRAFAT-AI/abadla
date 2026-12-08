"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  CheckCircle2,
  Lock,
  UserRound,
  Wallet
} from "lucide-react";
import type { FinanceSnapshot, ShiftView } from "@/modules/finance/types";
import { formatTime, moneyWithCurrency, toMinor } from "@/lib/money";
import { Badge, EmptyState, SectionCard, StatCard } from "@/components/finance/ui";

function parseAmount(value: string): number | null {
  const clean = value.trim();
  if (!clean) return null;
  const parsed = Number(clean.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return toMinor(parsed);
}

export function CashDesk({
  snapshot,
  currentUserId
}: {
  snapshot: FinanceSnapshot;
  currentUserId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openingInput, setOpeningInput] = useState("200");
  const [registerName, setRegisterName] = useState("الصندوق المركزي");
  const [countedOpening, setCountedOpening] = useState("");
  const [countedClosing, setCountedClosing] = useState("");
  const [handoverOpening, setHandoverOpening] = useState("");
  const [note, setNote] = useState("");
  const [cashType, setCashType] = useState<"CASH_DEPOSIT" | "CASH_WITHDRAWAL">("CASH_DEPOSIT");
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");

  const openShift = snapshot.openShift;
  const isResponsible = openShift?.employeeUserId === currentUserId;

  async function submitShift(payload: Record<string, unknown>, label: string) {
    if (busy) return;
    setBusy(label);
    setError(null);
    try {
      const response = await fetch("/api/finance/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error ?? "تعذّر تنفيذ العملية");
      setCountedOpening("");
      setCountedClosing("");
      setHandoverOpening("");
      setNote("");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "تعذّر تنفيذ العملية");
    } finally {
      setBusy(null);
    }
  }

  async function submitCashMovement() {
    if (busy) return;
    const amountMinor = parseAmount(cashAmount);
    if (!amountMinor || amountMinor <= 0) {
      setError("أدخل مبلغاً صحيحاً أكبر من صفر");
      return;
    }
    setBusy("cash");
    setError(null);
    try {
      const response = await fetch("/api/finance/cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: cashType,
          amountMinor,
          note: cashNote.trim() || undefined
        })
      });
      const result = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error ?? "تعذّر تسجيل الحركة");
      setCashAmount("");
      setCashNote("");
      router.refresh();
    } catch (movementError) {
      setError(movementError instanceof Error ? movementError.message : "تعذّر تسجيل الحركة");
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

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="رصيد الافتتاح المسجل"
          value={moneyWithCurrency(snapshot.register?.openingBalanceMinor ?? 0)}
          hint={snapshot.register ? `افتُتح ${formatTime(snapshot.register.openedAt)}` : "لم يُفتح الصندوق بعد"}
          icon={Wallet}
          tone="cash"
        />
        <StatCard
          label="الرصيد النقدي المتوقع الآن"
          value={moneyWithCurrency(snapshot.expectedCashMinor)}
          hint="افتتاح + نقد المبيعات والإيداعات − المصروفات والسحوبات والمرتجعات"
          icon={Banknote}
          tone="cash"
        />
        <StatCard
          label="المسؤول عن الصندوق"
          value={openShift?.employeeName ?? "لا أحد"}
          hint={
            openShift
              ? `منذ ${formatTime(openShift.openedAt)} · استلم من ${openShift.receivedFromName ?? "بداية اليوم"}`
              : "ابدأ باستلام موظف للصندوق"
          }
          icon={UserRound}
          tone={openShift ? "positive" : "default"}
        />
      </div>

      {!snapshot.register ? (
        <SectionCard
          title="فتح الصندوق المركزي"
          subtitle="سجّل النقدية الموجودة فعلياً في الصندوق عند بداية التشغيل. لا تُسجّل هنا أرصدة البنوك أو المحافظ."
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="block">
              <span className="label mb-1 block">اسم الصندوق</span>
              <input
                value={registerName}
                onChange={(event) => setRegisterName(event.target.value)}
                className="field py-2 text-xs"
              />
            </label>
            <label className="block">
              <span className="label mb-1 block">رصيد الافتتاح النقدي (₪)</span>
              <input
                value={openingInput}
                onChange={(event) => setOpeningInput(event.target.value)}
                inputMode="decimal"
                className="field py-2 text-left text-xs tabular-nums"
              />
            </label>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                const amount = parseAmount(openingInput);
                if (amount === null) {
                  setError("أدخل رصيد افتتاح صحيحاً");
                  return;
                }
                submitShift(
                  { action: "register", openingBalanceMinor: amount, name: registerName },
                  "register"
                );
              }}
              className="btn-saffron btn-sm"
            >
              {busy === "register" ? "جارٍ الفتح…" : "فتح الصندوق"}
            </button>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-ink/40">
            هذا الرصيد هو النقد الموجود في الصندوق فقط، وليس إيراداً. لا توجد أرصدة افتتاحية لبنك فلسطين أو جوال بي أو بال بي.
          </p>
        </SectionCard>
      ) : null}

      {snapshot.register && !openShift ? (
        <SectionCard
          title="استلام الصندوق"
          subtitle={`الرصيد المتوقع عند الاستلام: ${moneyWithCurrency(snapshot.expectedCashMinor)} — إدخال المبلغ الفعلي اختياري.`}
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="block">
              <span className="label mb-1 block">المبلغ الفعلي المعدود (اختياري)</span>
              <input
                value={countedOpening}
                onChange={(event) => setCountedOpening(event.target.value)}
                inputMode="decimal"
                placeholder="اتركه فارغاً إن لم تعدّ"
                className="field py-2 text-left text-xs tabular-nums"
              />
            </label>
            <label className="block">
              <span className="label mb-1 block">ملاحظة (اختياري)</span>
              <input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                className="field py-2 text-xs"
              />
            </label>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                const counted = countedOpening.trim() ? parseAmount(countedOpening) : null;
                if (countedOpening.trim() && counted === null) {
                  setError("المبلغ المعدود غير صالح");
                  return;
                }
                submitShift(
                  {
                    action: "open",
                    countedOpeningMinor: counted,
                    note: note.trim() || undefined
                  },
                  "open"
                );
              }}
              className="btn-saffron btn-sm"
            >
              {busy === "open" ? "جارٍ الاستلام…" : "استلام المسؤولية"}
            </button>
          </div>
        </SectionCard>
      ) : null}

      {openShift ? (
        <>
          <SectionCard
            title={`مسؤولية ${openShift.employeeName}`}
            subtitle={`بدأت ${formatTime(openShift.openedAt)} · الرصيد المتوقع عند بدء المسؤولية ${moneyWithCurrency(openShift.expectedOpeningMinor)}`}
            actions={<Badge tone="positive">مفتوحة</Badge>}
          >
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-toum/70 px-3 py-2">
                <p className="text-[10px] text-ink/40">المبيعات خلال المسؤولية</p>
                <p className="mt-1 text-sm font-bold tabular-nums">{moneyWithCurrency(openShift.totals.salesMinor)}</p>
              </div>
              <div className="rounded-xl bg-toum/70 px-3 py-2">
                <p className="text-[10px] text-ink/40">المبيعات النقدية</p>
                <p className="mt-1 text-sm font-bold tabular-nums">{moneyWithCurrency(openShift.totals.cashSalesMinor)}</p>
              </div>
              <div className="rounded-xl bg-toum/70 px-3 py-2">
                <p className="text-[10px] text-ink/40">المصروفات النقدية</p>
                <p className="mt-1 text-sm font-bold tabular-nums">{moneyWithCurrency(openShift.totals.cashExpensesMinor)}</p>
              </div>
              <div className="rounded-xl bg-saffron/15 px-3 py-2">
                <p className="text-[10px] text-ink/50">الرصيد المتوقع الآن</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-[#8a5a05]">{moneyWithCurrency(snapshot.expectedCashMinor)}</p>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-ink/10 p-3">
                <p className="text-xs font-bold">تسليم الصندوق وإغلاق المسؤولية</p>
                <p className="mt-1 text-[10px] leading-relaxed text-ink/40">
                  يُحفظ الرصيد المتوقع والفروقات إن أدخلت المبلغ الفعلي. لا يتم تصفير الصندوق.
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="block flex-1">
                    <span className="label mb-1 block">المبلغ الفعلي (اختياري)</span>
                    <input
                      value={countedClosing}
                      onChange={(event) => setCountedClosing(event.target.value)}
                      inputMode="decimal"
                      placeholder="اتركه فارغاً إن لم تعدّ"
                      className="field py-2 text-left text-xs tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      const counted = countedClosing.trim() ? parseAmount(countedClosing) : null;
                      if (countedClosing.trim() && counted === null) {
                        setError("المبلغ المعدود غير صالح");
                        return;
                      }
                      submitShift(
                        { action: "close", countedClosingMinor: counted, note: note.trim() || undefined },
                        "close"
                      );
                    }}
                    className="btn-ghost btn-sm"
                  >
                    {busy === "close" ? "جارٍ التسليم…" : "تسليم وإغلاق"}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-ink/10 p-3">
                <p className="text-xs font-bold">استلام المسؤولية من الموظف الحالي</p>
                <p className="mt-1 text-[10px] leading-relaxed text-ink/40">
                  {isResponsible
                    ? "أنت المسؤول الحالي — سلّم الصندوق أولاً ثم يستلمه موظف آخر."
                    : "يسجّل هذا الإجراء تسليم الموظف الحالي واستلامك بنفس الرصيد المتوقع."}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="block flex-1">
                    <span className="label mb-1 block">المبلغ الفعلي عند الاستلام (اختياري)</span>
                    <input
                      value={handoverOpening}
                      onChange={(event) => setHandoverOpening(event.target.value)}
                      inputMode="decimal"
                      placeholder="اتركه فارغاً"
                      className="field py-2 text-left text-xs tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy !== null || isResponsible}
                    onClick={() => {
                      const counted = handoverOpening.trim() ? parseAmount(handoverOpening) : null;
                      if (handoverOpening.trim() && counted === null) {
                        setError("المبلغ المعدود غير صالح");
                        return;
                      }
                      submitShift(
                        {
                          action: "handover",
                          countedClosingMinor: countedClosing.trim() ? parseAmount(countedClosing) : null,
                          countedOpeningMinor: counted,
                          note: note.trim() || undefined
                        },
                        "handover"
                      );
                    }}
                    className={clsx("btn-saffron btn-sm", isResponsible && "opacity-50")}
                  >
                    {busy === "handover" ? "جارٍ التسليم…" : "استلام المسؤولية"}
                  </button>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="حركة نقدية مباشرة" subtitle="إيداع أو سحب من الصندوق المركزي — تُسجَّل كحركة مالية مستقلة.">
            <div className="grid gap-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end">
              <div className="flex rounded-xl bg-ink/5 p-1">
                <button
                  type="button"
                  onClick={() => setCashType("CASH_DEPOSIT")}
                  className={clsx(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold",
                    cashType === "CASH_DEPOSIT" ? "bg-white text-parsley shadow-sm" : "text-ink/45"
                  )}
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" /> إيداع
                </button>
                <button
                  type="button"
                  onClick={() => setCashType("CASH_WITHDRAWAL")}
                  className={clsx(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold",
                    cashType === "CASH_WITHDRAWAL" ? "bg-white text-sumac shadow-sm" : "text-ink/45"
                  )}
                >
                  <ArrowUpFromLine className="h-3.5 w-3.5" /> سحب
                </button>
              </div>
              <label className="block">
                <span className="label mb-1 block">المبلغ (₪)</span>
                <input
                  value={cashAmount}
                  onChange={(event) => setCashAmount(event.target.value)}
                  inputMode="decimal"
                  className="field py-2 text-left text-xs tabular-nums"
                />
              </label>
              <label className="block">
                <span className="label mb-1 block">السبب / ملاحظة</span>
                <input
                  value={cashNote}
                  onChange={(event) => setCashNote(event.target.value)}
                  maxLength={500}
                  className="field py-2 text-xs"
                />
              </label>
              <button
                type="button"
                disabled={busy !== null}
                onClick={submitCashMovement}
                className={cashType === "CASH_DEPOSIT" ? "btn-ink btn-sm" : "btn-sumac btn-sm"}
              >
                {busy === "cash" ? "جارٍ التسجيل…" : cashType === "CASH_DEPOSIT" ? "تسجيل الإيداع" : "تسجيل السحب"}
              </button>
            </div>
          </SectionCard>
        </>
      ) : null}

      {snapshot.lastClosedShift ? (
        <SectionCard title="آخر تسليم صندوق" subtitle="سجل مستقل لكل فترة مسؤولية.">
          <ShiftSummaryCard shift={snapshot.lastClosedShift} />
        </SectionCard>
      ) : (
        <SectionCard title="آخر تسليم صندوق">
          <EmptyState title="لا يوجد تسليم سابق" hint="سيظهر هنا آخر موظف سلّم الصندوق مع الفرق النقدي إن وجد." />
        </SectionCard>
      )}

      <div className="flex items-start gap-2 rounded-2xl border border-ink/10 bg-white/60 px-4 py-3 text-[10px] leading-relaxed text-ink/45">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        الرصيد المتوقع يُحسب على الخادم من الحركات المالية فقط. لا يمكن للواجهة تحديد الرصيد النهائي، وتسليم الصندوق لا يُنشئ إيراداً أو مصروفاً.
      </div>
    </div>
  );
}

export function ShiftSummaryCard({ shift }: { shift: ShiftView }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold">{shift.employeeName}</p>
          <p className="text-[10px] text-ink/45">
            {formatTime(shift.openedAt)} — {shift.closedAt ? formatTime(shift.closedAt) : "مفتوحة"}
            {shift.receivedFromName ? ` · استلم من ${shift.receivedFromName}` : ""}
          </p>
        </div>
        <Badge tone={shift.status === "OPEN" ? "positive" : "muted"}>
          {shift.status === "OPEN" ? "مفتوحة" : "مغلقة"}
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
        <div className="rounded-xl bg-toum/70 px-3 py-2">
          <p className="text-ink/40">المبيعات</p>
          <p className="mt-1 font-bold tabular-nums">{moneyWithCurrency(shift.totals.salesMinor)}</p>
        </div>
        <div className="rounded-xl bg-toum/70 px-3 py-2">
          <p className="text-ink/40">المصروفات</p>
          <p className="mt-1 font-bold tabular-nums">{moneyWithCurrency(shift.totals.expensesMinor)}</p>
        </div>
        <div className="rounded-xl bg-toum/70 px-3 py-2">
          <p className="text-ink/40">المتوقع عند التسليم</p>
          <p className="mt-1 font-bold tabular-nums">{moneyWithCurrency(shift.expectedClosingMinor ?? 0)}</p>
        </div>
        <div className="rounded-xl bg-toum/70 px-3 py-2">
          <p className="text-ink/40">الفرق</p>
          <p
            className={clsx(
              "mt-1 font-bold tabular-nums",
              (shift.closingDifferenceMinor ?? 0) === 0 ? "text-parsley" : "text-sumac"
            )}
          >
            {shift.closingDifferenceMinor === null ? "—" : moneyWithCurrency(shift.closingDifferenceMinor)}
          </p>
        </div>
      </div>
      {shift.totals.byMethod.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {shift.totals.byMethod.map((method) => (
            <span key={method.key} className="chip text-[10px]">
              {method.name}: <span className="font-bold tabular-nums">{moneyWithCurrency(method.amountMinor)}</span>
            </span>
          ))}
        </div>
      ) : null}
      {shift.note ? <p className="text-[10px] text-ink/45">ملاحظة: {shift.note}</p> : null}
      {shift.closingDifferenceMinor !== null && shift.closingDifferenceMinor !== 0 ? (
        <p className="flex items-center gap-1.5 text-[10px] font-semibold text-sumac">
          <AlertTriangle className="h-3 w-3" /> فرق نقدي محفوظ في سجل التسليم — راجعه مع الموظف.
        </p>
      ) : shift.countedClosingMinor !== null ? (
        <p className="flex items-center gap-1.5 text-[10px] font-semibold text-parsley">
          <CheckCircle2 className="h-3 w-3" /> المبلغ الفعلي مطابق للمتوقع.
        </p>
      ) : null}
    </div>
  );
}
