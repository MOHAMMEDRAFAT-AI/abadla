"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Plus,
  ReceiptText,
  Settings2
} from "lucide-react";
import type { ExpenseCategoryView, FinanceMethodView } from "@/modules/finance/types";
import type { FinanceSettings } from "@/modules/finance/settings";
import { EXPENSE_GROUP_LABEL } from "@/lib/finance";
import { Badge, SectionCard } from "@/components/finance/ui";

type Busy = string | null;

export function SettingsManager({
  methods,
  categories,
  settings
}: {
  methods: FinanceMethodView[];
  categories: ExpenseCategoryView[];
  settings: FinanceSettings;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // إعدادات يوم العمل
  const [hour, setHour] = useState(String(settings.businessDayStartHour));
  const [timeZone, setTimeZone] = useState(settings.timeZone);
  const [autoApprove, setAutoApprove] = useState(settings.expenseAutoApprove);

  // وسيلة دفع جديدة
  const [methodKey, setMethodKey] = useState("");
  const [methodName, setMethodName] = useState("");
  const [methodKind, setMethodKind] = useState<"CASH" | "ELECTRONIC">("ELECTRONIC");

  // تصنيف مصروف جديد
  const [categoryKey, setCategoryKey] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [categoryGroup, setCategoryGroup] = useState<"FOOD" | "OPERATIONAL" | "ADMIN">("OPERATIONAL");

  function reportError(value: unknown, fallback: string) {
    setError(value instanceof Error ? value.message : fallback);
    setSuccess(null);
  }

  async function send(url: string, init: RequestInit, okMessage: string) {
    const response = await fetch(url, init);
    const payload = (await response.json()) as { ok: boolean; error?: string };
    if (!response.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تنفيذ العملية");
    setSuccess(okMessage);
    setError(null);
    router.refresh();
  }

  async function saveSettings() {
    if (busy) return;
    const parsedHour = Number(hour);
    if (!Number.isInteger(parsedHour) || parsedHour < 0 || parsedHour > 23) {
      setError("ساعة بداية يوم العمل يجب أن تكون بين 0 و23");
      return;
    }
    setBusy("settings");
    try {
      await send(
        "/api/finance/settings",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessDayStartHour: parsedHour,
            timeZone,
            expenseAutoApprove: autoApprove
          })
        },
        "تم حفظ إعدادات الإدارة المالية."
      );
    } catch (settingsError) {
      reportError(settingsError, "تعذّر حفظ الإعدادات");
    } finally {
      setBusy(null);
    }
  }

  async function createMethod() {
    if (busy) return;
    if (!methodKey.trim() || !methodName.trim()) {
      setError("مفتاح واسم وسيلة الدفع مطلوبان");
      return;
    }
    setBusy("method-create");
    try {
      await send(
        "/api/finance/payment-methods",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: methodKey.trim().toUpperCase(),
            name: methodName.trim(),
            kind: methodKind,
            isCash: methodKind === "CASH",
            sortOrder: 100
          })
        },
        "تمت إضافة وسيلة الدفع."
      );
      setMethodKey("");
      setMethodName("");
    } catch (methodError) {
      reportError(methodError, "تعذّر إضافة وسيلة الدفع");
    } finally {
      setBusy(null);
    }
  }

  async function toggleMethod(method: FinanceMethodView) {
    if (busy) return;
    setBusy(`method-toggle:${method.id}`);
    try {
      await send(
        `/api/finance/payment-methods/${method.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !method.isActive })
        },
        method.isActive ? "تم تعطيل وسيلة الدفع." : "تم تفعيل وسيلة الدفع."
      );
    } catch (methodError) {
      reportError(methodError, "تعذّر تعديل وسيلة الدفع");
    } finally {
      setBusy(null);
    }
  }

  async function renameMethod(method: FinanceMethodView) {
    if (busy) return;
    const name = window.prompt("اسم وسيلة الدفع", method.name);
    if (name === null || !name.trim() || name.trim() === method.name) return;
    setBusy(`method-rename:${method.id}`);
    try {
      await send(
        `/api/finance/payment-methods/${method.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim() })
        },
        "تم تحديث اسم وسيلة الدفع."
      );
    } catch (methodError) {
      reportError(methodError, "تعذّر تعديل وسيلة الدفع");
    } finally {
      setBusy(null);
    }
  }

  async function createCategory() {
    if (busy) return;
    if (!categoryKey.trim() || !categoryName.trim()) {
      setError("مفتاح واسم التصنيف مطلوبان");
      return;
    }
    setBusy("category-create");
    try {
      await send(
        "/api/finance/expense-categories",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: categoryKey.trim().toUpperCase(),
            name: categoryName.trim(),
            group: categoryGroup,
            sortOrder: 100
          })
        },
        "تمت إضافة تصنيف المصروف."
      );
      setCategoryKey("");
      setCategoryName("");
    } catch (categoryError) {
      reportError(categoryError, "تعذّر إضافة التصنيف");
    } finally {
      setBusy(null);
    }
  }

  async function toggleCategory(category: ExpenseCategoryView) {
    if (busy) return;
    setBusy(`category-toggle:${category.id}`);
    try {
      await send(
        `/api/finance/expense-categories/${category.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !category.isActive })
        },
        category.isActive ? "تم تعطيل التصنيف." : "تم تفعيل التصنيف."
      );
    } catch (categoryError) {
      reportError(categoryError, "تعذّر تعديل التصنيف");
    } finally {
      setBusy(null);
    }
  }

  async function renameCategory(category: ExpenseCategoryView) {
    if (busy) return;
    const name = window.prompt("اسم التصنيف", category.name);
    if (name === null || !name.trim() || name.trim() === category.name) return;
    setBusy(`category-rename:${category.id}`);
    try {
      await send(
        `/api/finance/expense-categories/${category.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim() })
        },
        "تم تحديث اسم التصنيف."
      );
    } catch (categoryError) {
      reportError(categoryError, "تعذّر تعديل التصنيف");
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
        title="إعدادات يوم العمل والاعتماد"
        subtitle="تتحكم في طريقة احتساب يوم العمل المالي وسلوك اعتماد المصروفات."
      >
        <div className="grid gap-3 md:grid-cols-3">
          <label className="block">
            <span className="label mb-1 block">بداية يوم العمل (الساعة 0-23)</span>
            <input
              value={hour}
              onChange={(event) => setHour(event.target.value)}
              inputMode="numeric"
              className="field py-2 text-left text-xs tabular-nums"
            />
            <span className="mt-1 block text-[10px] text-ink/40">
              افتراضياً 4 صباحاً — لا يُفترض منتصف الليل.
            </span>
          </label>
          <label className="block">
            <span className="label mb-1 block">المنطقة الزمنية</span>
            <input
              value={timeZone}
              onChange={(event) => setTimeZone(event.target.value)}
              className="field py-2 text-left text-xs"
            />
            <span className="mt-1 block text-[10px] text-ink/40">مثال: Asia/Gaza</span>
          </label>
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-ink/10 px-3 py-2">
            <div>
              <p className="text-[11px] font-semibold">الاعتماد التلقائي للمصروفات</p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-ink/40">
                عند التفعيل يُعتمد مصروف الكاشير فوراً ويُخصم من السجل المالي.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAutoApprove((value) => !value)}
              className={clsx(
                "inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold transition",
                autoApprove
                  ? "border-parsley/30 bg-parsley/10 text-parsley"
                  : "border-ink/15 bg-white text-ink/50"
              )}
            >
              <span
                className={clsx(
                  "h-2 w-2 rounded-full",
                  autoApprove ? "bg-parsley" : "bg-ink/30"
                )}
              />
              {autoApprove ? "مفعّل" : "معطّل"}
            </button>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={saveSettings} disabled={busy !== null} className="btn-ink btn-sm">
            <Settings2 className="h-4 w-4" />
            {busy === "settings" ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
          </button>
        </div>
      </SectionCard>

      <SectionCard
        title="وسائل الدفع"
        subtitle="CASH وPALESTINE_BANK وJAWWAL_PAY وPALPAY قابلة للتفعيل والتعطيل وإعادة التسمية."
        padded={false}
      >
        <div className="scroll-x">
          <table className="w-full min-w-[720px] text-right text-xs">
            <thead className="bg-ink/[0.03] text-[10px] text-ink/45">
              <tr>
                <th className="px-4 py-2.5 font-semibold">الاسم</th>
                <th className="px-4 py-2.5 font-semibold">المفتاح</th>
                <th className="px-4 py-2.5 font-semibold">النوع</th>
                <th className="px-4 py-2.5 font-semibold">نقدي؟</th>
                <th className="px-4 py-2.5 font-semibold">الحالة</th>
                <th className="px-4 py-2.5 font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {methods.map((method) => (
                <tr key={method.id} className="border-t border-ink/8">
                  <td className="px-4 py-3 font-semibold">{method.name}</td>
                  <td className="px-4 py-3 font-mono text-[10px] text-ink/50">{method.key}</td>
                  <td className="px-4 py-3 text-ink/55">
                    {method.kind === "CASH" ? "نقدي" : "إلكتروني"}
                  </td>
                  <td className="px-4 py-3">
                    {method.isCash ? <Badge tone="warning">نقدي</Badge> : <span className="text-ink/30">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={method.isActive ? "positive" : "muted"}>
                      {method.isActive ? "مفعّلة" : "معطّلة"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => renameMethod(method)}
                        className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-[10px] font-bold text-ink/60 hover:border-ink/30"
                      >
                        إعادة تسمية
                      </button>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => toggleMethod(method)}
                        className={clsx(
                          "rounded-lg border px-2 py-1 text-[10px] font-bold",
                          method.isActive
                            ? "border-sumac/25 bg-sumac/10 text-sumac hover:bg-sumac/20"
                            : "border-parsley/30 bg-parsley/10 text-parsley hover:bg-parsley/20"
                        )}
                      >
                        {method.isActive ? "تعطيل" : "تفعيل"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 border-t border-ink/10 p-4 md:grid-cols-5">
          <label className="block">
            <span className="label mb-1 block">المفتاح</span>
            <input
              value={methodKey}
              onChange={(event) => setMethodKey(event.target.value)}
              placeholder="NEW_METHOD"
              className="field py-2 text-left text-xs font-mono"
            />
          </label>
          <label className="block md:col-span-2">
            <span className="label mb-1 block">الاسم</span>
            <input
              value={methodName}
              onChange={(event) => setMethodName(event.target.value)}
              className="field py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="label mb-1 block">النوع</span>
            <select
              value={methodKind}
              onChange={(event) => setMethodKind(event.target.value as "CASH" | "ELECTRONIC")}
              className="field py-2 text-xs"
            >
              <option value="CASH">نقدي</option>
              <option value="ELECTRONIC">إلكتروني</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={createMethod}
              disabled={busy !== null}
              className="btn-saffron btn-sm w-full"
            >
              <Plus className="h-4 w-4" /> إضافة
            </button>
          </div>
        </div>
        <p className="px-4 pb-3 text-[10px] leading-relaxed text-ink/40">
          <CreditCard className="mr-1 inline h-3 w-3" />
          تعطيل وسيلة لا يحذف حركاتها السابقة. لا تُسجَّل أرصدة افتتاحية للبنوك أو المحافظ.
        </p>
      </SectionCard>

      <SectionCard
        title="تصنيفات المصروفات"
        subtitle="غذائية وتشغيلية وإدارية — كل تصنيف له مفتاح ثابت لا يتغير عند إعادة التسمية."
        padded={false}
      >
        <div className="scroll-x">
          <table className="w-full min-w-[640px] text-right text-xs">
            <thead className="bg-ink/[0.03] text-[10px] text-ink/45">
              <tr>
                <th className="px-4 py-2.5 font-semibold">الاسم</th>
                <th className="px-4 py-2.5 font-semibold">المفتاح</th>
                <th className="px-4 py-2.5 font-semibold">المجموعة</th>
                <th className="px-4 py-2.5 font-semibold">الحالة</th>
                <th className="px-4 py-2.5 font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id} className="border-t border-ink/8">
                  <td className="px-4 py-3 font-semibold">{category.name}</td>
                  <td className="px-4 py-3 font-mono text-[10px] text-ink/50">{category.key}</td>
                  <td className="px-4 py-3 text-ink/55">
                    {EXPENSE_GROUP_LABEL[category.group] ?? category.group}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={category.isActive ? "positive" : "muted"}>
                      {category.isActive ? "مفعّل" : "معطّل"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => renameCategory(category)}
                        className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-[10px] font-bold text-ink/60 hover:border-ink/30"
                      >
                        إعادة تسمية
                      </button>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => toggleCategory(category)}
                        className={clsx(
                          "rounded-lg border px-2 py-1 text-[10px] font-bold",
                          category.isActive
                            ? "border-sumac/25 bg-sumac/10 text-sumac hover:bg-sumac/20"
                            : "border-parsley/30 bg-parsley/10 text-parsley hover:bg-parsley/20"
                        )}
                      >
                        {category.isActive ? "تعطيل" : "تفعيل"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 border-t border-ink/10 p-4 md:grid-cols-5">
          <label className="block">
            <span className="label mb-1 block">المفتاح</span>
            <input
              value={categoryKey}
              onChange={(event) => setCategoryKey(event.target.value)}
              placeholder="NEW_CATEGORY"
              className="field py-2 text-left text-xs font-mono"
            />
          </label>
          <label className="block md:col-span-2">
            <span className="label mb-1 block">الاسم</span>
            <input
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              className="field py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="label mb-1 block">المجموعة</span>
            <select
              value={categoryGroup}
              onChange={(event) =>
                setCategoryGroup(event.target.value as "FOOD" | "OPERATIONAL" | "ADMIN")
              }
              className="field py-2 text-xs"
            >
              <option value="FOOD">غذائية</option>
              <option value="OPERATIONAL">تشغيلية</option>
              <option value="ADMIN">إدارية</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={createCategory}
              disabled={busy !== null}
              className="btn-saffron btn-sm w-full"
            >
              <Plus className="h-4 w-4" /> إضافة
            </button>
          </div>
        </div>
        <p className="px-4 pb-3 text-[10px] leading-relaxed text-ink/40">
          <ReceiptText className="mr-1 inline h-3 w-3" />
          تعطيل تصنيف يمنع استخدامه في مصروفات جديدة دون التأثير على المصروفات السابقة.
        </p>
      </SectionCard>
    </div>
  );
}
