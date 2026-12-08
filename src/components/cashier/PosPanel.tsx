"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ImageOff,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  UserRound,
  Utensils,
  X
} from "lucide-react";
import type { CategoryView, MenuItemView } from "@/modules/catalog/types";
import type { EditableLine } from "@/modules/billing/types";
import type { CashierTable } from "@/modules/tables/types";
import { finalTotalMinor, isDiscountValid } from "@/lib/tables";
import { fromMinor, money, moneyWithCurrency, num, toMinor } from "@/lib/money";
import { QtyStepper } from "@/components/ui";
import { PosItemSheet } from "@/components/cashier/PosItemSheet";

type Channel = "DINE_IN" | "DELIVERY";

export function PosPanel({
  menu,
  tables,
  initialChannel = "DINE_IN",
  initialTableId,
  onClose,
  onCreated,
  notify
}: {
  menu: CategoryView[];
  tables: CashierTable[];
  initialChannel?: Channel;
  initialTableId?: string;
  onClose: () => void;
  onCreated: (orderId: string, orderNumber: number) => void;
  notify: (message: string, tone?: "ok" | "error") => void;
}) {
  const [channel, setChannel] = useState<Channel>(initialChannel);
  const [tableId, setTableId] = useState(initialTableId ?? "");
  const [deliveryName, setDeliveryName] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [note, setNote] = useState("");
  const [discountInput, setDiscountInput] = useState("0");
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState(menu[0]?.id ?? "");
  const [config, setConfig] = useState<{ item: MenuItemView; line?: EditableLine } | null>(null);
  const [submitting, setSubmitting] = useState<"draft" | "confirm" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKey = useRef("");

  useEffect(() => {
    if (!idempotencyKey.current) {
      idempotencyKey.current =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? `pos-${crypto.randomUUID()}`
          : `pos-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const subtotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0),
    [lines]
  );
  const discountMinor = useMemo(() => {
    const value = Number(discountInput.replace(",", "."));
    return Number.isFinite(value) ? toMinor(Math.max(0, value)) : 0;
  }, [discountInput]);
  const discountInvalid = !isDiscountValid(subtotal, discountMinor);
  const total = finalTotalMinor(subtotal, discountMinor);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);

  const filteredItems = useMemo(() => {
    const term = search.trim();
    return menu
      .flatMap((category) => category.items)
      .filter((item) => {
        if (term) return item.name.includes(term);
        return item.categoryId === categoryId;
      });
  }, [menu, categoryId, search]);

  const availableTables = tables.filter((table) => table.status === "AVAILABLE");
  const selectedTable = tables.find((table) => table.id === tableId) ?? null;
  const deliveryReady =
    deliveryName.trim().length >= 2 &&
    deliveryPhone.trim().length >= 6 &&
    deliveryAddress.trim().length >= 5;

  function addLine(line: EditableLine) {
    setLines((current) => {
      const existing = current.find(
        (entry) =>
          entry.menuItemId === line.menuItemId &&
          entry.note === line.note &&
          entry.options.map((option) => option.optionId).sort().join(",") ===
            line.options.map((option) => option.optionId).sort().join(",")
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
  }

  function replaceLine(line: EditableLine) {
    setLines((current) => current.map((entry) => (entry.key === line.key ? line : entry)));
  }

  function updateQuantity(key: string, quantity: number) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, quantity } : line))
    );
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key));
  }

  function pickItem(item: MenuItemView) {
    if (!item.isAvailable) return;
    if (item.optionGroups.length > 0) {
      setConfig({ item });
      return;
    }
    addLine({
      key: `c-${item.id}--${Date.now()}`,
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      unitPriceMinor: item.basePriceMinor,
      quantity: 1,
      note: "",
      options: [],
      source: "CASHIER_ADDED"
    });
  }

  function editLine(line: EditableLine) {
    const item = menu
      .flatMap((category) => category.items)
      .find((entry) => entry.id === line.menuItemId);
    if (!item) {
      notify("هذا الصنف لم يعد متاحاً في القائمة", "error");
      return;
    }
    setConfig({ item, line });
  }

  async function submit(confirm: boolean) {
    if (submitting) return;
    setError(null);
    if (lines.length === 0) {
      setError("السلة فارغة — أضف صنفاً واحداً على الأقل");
      return;
    }
    if (channel === "DINE_IN" && !tableId) {
      setError("اختر طاولة للطلب");
      return;
    }
    if (channel === "DELIVERY" && !deliveryReady) {
      setError("أكمل بيانات التوصيل: الاسم، الجوال، والعنوان");
      return;
    }
    if (discountInvalid) {
      setError("قيمة الخصم أكبر من المجموع الفرعي");
      return;
    }
    setSubmitting(confirm ? "confirm" : "draft");
    try {
      const response = await fetch("/api/cashier/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          tableId: channel === "DINE_IN" ? tableId : undefined,
          deliveryName: channel === "DELIVERY" ? deliveryName.trim() : undefined,
          deliveryPhone: channel === "DELIVERY" ? deliveryPhone.trim() : undefined,
          deliveryAddress: channel === "DELIVERY" ? deliveryAddress.trim() : undefined,
          note: note.trim() || undefined,
          discountMinor,
          confirm,
          idempotencyKey: idempotencyKey.current,
          items: lines.map((line) => ({
            menuItemId: line.menuItemId,
            quantity: line.quantity,
            optionIds: line.options
              .map((option) => option.optionId)
              .filter((id): id is string => !!id),
            note: line.note || undefined
          }))
        })
      });
      const payload = (await response.json()) as {
        ok: boolean;
        data?: { id: string; orderNumber: number; status: string };
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error ?? "تعذّر إنشاء الطلب");
      }
      notify(
        confirm
          ? `تم تأكيد الطلب #${num(payload.data.orderNumber)} — جاهز للتحصيل`
          : `تم حفظ الطلب #${num(payload.data.orderNumber)} كمسودة`
      );
      onCreated(payload.data.id, payload.data.orderNumber);
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "تعذّر إنشاء الطلب";
      setError(message);
      notify(message, "error");
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink/55 backdrop-blur-[2px]">
      <div className="mx-auto flex h-[100dvh] w-full max-w-[1500px] flex-col overflow-hidden bg-[#f1ebdd] shadow-2xl sm:h-[calc(100dvh-1.5rem)] sm:my-3 sm:rounded-[2rem]">
        <header className="flex flex-wrap items-center gap-3 border-b border-ink/10 bg-white/80 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ink text-saffron">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-semibold text-sumac">نقطة بيع الكاشير</p>
              <h2 className="text-xl leading-tight">طلب جديد</h2>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-ink/5 p-1">
            <button
              type="button"
              onClick={() => setChannel("DINE_IN")}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                channel === "DINE_IN" ? "bg-white text-ink shadow-sm" : "text-ink/45 hover:text-ink"
              )}
            >
              <Utensils className="h-3.5 w-3.5" /> طاولة
            </button>
            <button
              type="button"
              onClick={() => setChannel("DELIVERY")}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                channel === "DELIVERY" ? "bg-white text-ink shadow-sm" : "text-ink/45 hover:text-ink"
              )}
            >
              <Truck className="h-3.5 w-3.5" /> توصيل
            </button>
          </div>
          <div className="mr-auto flex items-center gap-2">
            {selectedTable && channel === "DINE_IN" ? (
              <span className="hidden items-center gap-1.5 rounded-full border border-parsley/30 bg-parsley/10 px-3 py-1.5 text-[11px] font-bold text-parsley sm:inline-flex">
                <Utensils className="h-3 w-3" /> طاولة {num(selectedTable.number)}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نقطة البيع"
              className="grid h-9 w-9 place-items-center rounded-xl border border-ink/12 bg-white text-ink/55 transition hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_420px]">
          <section className="min-h-0 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="relative mb-3">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/30" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث عن صنف في القائمة…"
                className="field bg-white py-2.5 pr-9 text-xs"
              />
            </div>

            {!search ? (
              <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">
                {menu.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setCategoryId(category.id)}
                    className={clsx(
                      "shrink-0 rounded-full px-3.5 py-2 text-[11px] font-semibold transition",
                      categoryId === category.id
                        ? "bg-ink text-toum shadow-sm"
                        : "border border-ink/10 bg-white/70 text-ink/55 hover:text-ink"
                    )}
                  >
                    {category.name}
                    <span
                      className={clsx(
                        "mr-1.5 text-[9px] tabular-nums",
                        categoryId === category.id ? "text-saffron" : "text-ink/30"
                      )}
                    >
                      {num(category.items.length)}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.isAvailable}
                  onClick={() => pickItem(item)}
                  className={clsx(
                    "group relative flex items-center gap-2.5 rounded-2xl border border-ink/10 bg-white/80 p-2.5 text-right transition hover:border-saffron/60 hover:bg-white hover:shadow-md",
                    !item.isAvailable && "opacity-40"
                  )}
                >
                  <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-smoke">
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-ink/25">
                        <ImageOff className="h-5 w-5" />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold leading-tight">
                      {item.name}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-[10px] text-ink/45">
                      <span className="font-bold tabular-nums text-ink/70">
                        {moneyWithCurrency(item.basePriceMinor)}
                      </span>
                      {item.optionGroups.length > 0 ? <span>· خيارات</span> : null}
                    </span>
                    {!item.isAvailable ? (
                      <span className="mt-0.5 block text-[9px] font-bold text-sumac">غير متاح</span>
                    ) : null}
                  </span>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-saffron/15 text-ink transition group-hover:bg-saffron group-hover:text-ink">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>

            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-16 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-ink/5">
                  <Search className="h-5 w-5 text-ink/25" />
                </span>
                <p className="text-xs font-semibold text-ink/50">لا توجد أصناف مطابقة</p>
              </div>
            ) : null}
          </section>

          <aside className="flex min-h-0 flex-col border-t border-ink/10 bg-white/70 lg:border-r lg:border-t-0">
            <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3">
              <div>
                <h3 className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <ShoppingBag className="h-4 w-4 text-sumac" /> سلة الطلب
                  <span className="rounded-full bg-ink px-1.5 py-0.5 text-[9px] font-bold text-toum tabular-nums">
                    {num(count)}
                  </span>
                </h3>
                <p className="mt-0.5 text-[10px] text-ink/40">
                  {channel === "DINE_IN" ? "داخل المطعم" : "توصيل (دليفري)"}
                </p>
              </div>
              {lines.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setLines([])}
                  className="text-[10px] font-semibold text-sumac/80 transition hover:text-sumac"
                >
                  تفريغ السلة
                </button>
              ) : null}
            </div>

            <div className="min-h-[140px] flex-1 overflow-y-auto px-4 py-3">
              {lines.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink/5 text-ink/25">
                    <ShoppingBag className="h-5 w-5" />
                  </span>
                  <p className="text-xs font-semibold text-ink/45">السلة فارغة</p>
                  <p className="max-w-[200px] text-[10px] leading-relaxed text-ink/30">
                    اضغط على أي صنف من القائمة لإضافته، أو افتح صنفاً لاختيار الخيارات.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-ink/8">
                  {lines.map((line) => (
                    <li key={line.key} className="py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold">{line.name}</p>
                          {line.options.length > 0 ? (
                            <p className="mt-0.5 text-[10px] leading-relaxed text-ink/45">
                              {line.options.map((option) => option.name).join(" · ")}
                            </p>
                          ) : null}
                          {line.note ? (
                            <p className="mt-0.5 text-[10px] text-sumac">«{line.note}»</p>
                          ) : null}
                          <p className="mt-0.5 text-[9px] text-ink/35 tabular-nums">
                            الوحدة {moneyWithCurrency(line.unitPriceMinor)}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-bold tabular-nums">
                          {money(line.unitPriceMinor * line.quantity)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <QtyStepper
                          size="sm"
                          value={line.quantity}
                          onChange={(quantity) => updateQuantity(line.key, quantity)}
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => editLine(line)}
                            aria-label={`تعديل ${line.name}`}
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
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="max-h-[52%] shrink-0 overflow-y-auto border-t border-ink/10 bg-toum/60 px-4 py-3">
              {channel === "DINE_IN" ? (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-bold">اختر الطاولة</p>
                    <span className="text-[10px] text-ink/40">
                      {num(availableTables.length)} متاحة من {num(tables.length)}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {tables.map((table) => {
                      const active = table.id === tableId;
                      const disabled = table.status !== "AVAILABLE" && !active;
                      return (
                        <button
                          key={table.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => setTableId(table.id)}
                          className={clsx(
                            "relative rounded-xl border py-2 text-xs font-bold tabular-nums transition",
                            disabled
                              ? "cursor-not-allowed border-ink/8 bg-ink/5 text-ink/25"
                              : active
                                ? "border-ink bg-ink text-saffron shadow-md"
                                : "border-parsley/25 bg-white text-ink/70 hover:border-parsley/60 hover:text-ink"
                          )}
                          title={
                            table.status === "AVAILABLE"
                              ? `طاولة ${table.number} متاحة`
                              : `طاولة ${table.number} غير متاحة`
                          }
                        >
                          {num(table.number)}
                          {disabled ? (
                            <span className="mt-0.5 block text-[8px] font-semibold">مشغولة</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  {tables.length === 0 ? (
                    <p className="rounded-lg bg-saffron/15 px-2 py-1.5 text-[10px] text-[#8a5a05]">
                      لا توجد طاولات معرّفة لهذا الفرع.
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-bold">بيانات التوصيل</p>
                  <div className="relative">
                    <UserRound className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/30" />
                    <input
                      value={deliveryName}
                      onChange={(event) => setDeliveryName(event.target.value)}
                      maxLength={120}
                      placeholder="اسم المستلم"
                      className="field bg-white py-2 pr-8 text-xs"
                    />
                  </div>
                  <div className="relative">
                    <Phone className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/30" />
                    <input
                      value={deliveryPhone}
                      onChange={(event) => setDeliveryPhone(event.target.value)}
                      maxLength={40}
                      type="tel"
                      dir="ltr"
                      placeholder="059xxxxxxx"
                      className="field bg-white py-2 pr-8 text-left text-xs"
                    />
                  </div>
                  <div className="relative">
                    <MapPin className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-ink/30" />
                    <textarea
                      value={deliveryAddress}
                      onChange={(event) => setDeliveryAddress(event.target.value)}
                      maxLength={300}
                      rows={2}
                      placeholder="الحي، الشارع، أقرب معلم…"
                      className="field resize-none bg-white py-2 pr-8 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="mt-3">
                <label htmlFor="pos-note" className="mb-1 block text-[10px] font-bold text-ink/55">
                  ملاحظة الطلب
                </label>
                <textarea
                  id="pos-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="أي طلبات خاصة للطلب كاملاً…"
                  className="field resize-none bg-white text-xs"
                />
              </div>

              <div className="mt-3 rounded-xl border border-ink/10 bg-white/70 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="shrink-0 text-ink/55">الخصم</span>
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
                            percent === 0
                              ? "0"
                              : fromMinor(Math.round((subtotal * percent) / 100)).toString()
                          )
                        }
                        className="rounded-lg border border-ink/12 px-2 py-1.5 text-[10px] font-semibold text-ink/55 transition hover:border-ink/30 hover:text-ink"
                      >
                        {percent === 0 ? "مسح" : `${num(percent)}%`}
                      </button>
                    ))}
                  </div>
                </div>
                {discountInvalid ? (
                  <p className="mt-1 text-[10px] font-semibold text-sumac">
                    الخصم أكبر من المجموع الفرعي.
                  </p>
                ) : null}
                <div className="mt-2 flex items-center justify-between border-t border-dashed border-ink/15 pt-2 text-xs text-ink/55">
                  <span>المجموع الفرعي</span>
                  <span className="tabular-nums">{moneyWithCurrency(subtotal)}</span>
                </div>
                {discountMinor > 0 ? (
                  <div className="mt-1 flex items-center justify-between text-xs text-sumac">
                    <span>الخصم</span>
                    <span className="tabular-nums">− {moneyWithCurrency(discountMinor)}</span>
                  </div>
                ) : null}
                <div className="mt-2 flex items-end justify-between border-t border-dashed border-ink/15 pt-2">
                  <span className="text-sm font-bold">الإجمالي</span>
                  <span className="font-display text-2xl tabular-nums">
                    {moneyWithCurrency(total)}
                  </span>
                </div>
              </div>

              {error ? (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-sumac/10 px-2.5 py-2 text-[11px] font-semibold text-sumac">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {error}
                </p>
              ) : null}

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => submit(false)}
                  disabled={submitting !== null}
                  className="btn-ghost btn-sm justify-center"
                >
                  <Banknote className="h-3.5 w-3.5" />
                  {submitting === "draft" ? "جارٍ الحفظ…" : "حفظ كمسودة"}
                </button>
                <button
                  type="button"
                  onClick={() => submit(true)}
                  disabled={submitting !== null}
                  className="btn-saffron btn-sm justify-center"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {submitting === "confirm" ? "جارٍ التأكيد…" : "تأكيد الطلب"}
                </button>
              </div>
              <p className="mt-2 text-center text-[9px] leading-relaxed text-ink/30">
                الأسعار تُحسب على الخادم. بعد الإنشاء يُفتح الطلب للتحصيل أو التعديل قبل الدفع.
              </p>
            </div>
          </aside>
        </div>
      </div>

      <PosItemSheet
        open={config !== null}
        item={config?.item ?? null}
        initialLine={config?.line}
        onClose={() => setConfig(null)}
        onConfirm={(line) => {
          if (config?.line) replaceLine(line);
          else addLine(line);
        }}
      />
    </div>
  );
}
