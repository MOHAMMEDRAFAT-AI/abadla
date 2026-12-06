"use client";

import { Trash2, ShoppingBag, ArrowLeft, Check, Lock, Truck, Utensils } from "lucide-react";
import { validateTablePin } from "@/lib/table-pin";
import type { CartLine, TableView } from "@/modules/catalog/types";
import { money, moneyWithCurrency, num } from "@/lib/money";
import { DEFAULT_ITEM_IMAGE } from "@/lib/constants";
import { QtyStepper, Sheet } from "@/components/ui";

export function CartSheet({
  open,
  onClose,
  lines,
  tables,
  channel,
  onChannelChange,
  isAddingToExisting = false,
  tableId,
  onTableChange,
  tablePin,
  onTablePinChange,
  deliveryName,
  onDeliveryNameChange,
  deliveryPhone,
  onDeliveryPhoneChange,
  deliveryAddress,
  onDeliveryAddressChange,
  note,
  onNoteChange,
  onQuantity,
  onRemove,
  onSubmit,
  submitting,
  error,
  totalMinor
}: {
  open: boolean;
  onClose: () => void;
  lines: CartLine[];
  tables: TableView[];
  channel: "DINE_IN" | "DELIVERY";
  onChannelChange: (channel: "DINE_IN" | "DELIVERY") => void;
  isAddingToExisting?: boolean;
  tableId: string;
  onTableChange: (id: string) => void;
  tablePin: string;
  onTablePinChange: (v: string) => void;
  deliveryName: string;
  onDeliveryNameChange: (v: string) => void;
  deliveryPhone: string;
  onDeliveryPhoneChange: (v: string) => void;
  deliveryAddress: string;
  onDeliveryAddressChange: (v: string) => void;
  note: string;
  onNoteChange: (note: string) => void;
  onQuantity: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  totalMinor: number;
}) {
  const deliveryReady =
    deliveryName.trim().length >= 2 &&
    deliveryPhone.trim().length >= 6 &&
    deliveryAddress.trim().length >= 5;
  const selectedTable = tables.find((t) => t.id === tableId);
  const pinCheck = validateTablePin(tablePin);
  const dineInReady =
    isAddingToExisting ||
    (Boolean(tableId) && !selectedTable?.isOccupied && pinCheck.ok);
  const canSubmit = channel === "DELIVERY" ? deliveryReady : dineInReady;
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="سلة الطلب"
      subtitle={count > 0 ? `${num(count)} صنف · راجع طلبك قبل الإرسال` : "سلتك فارغة حالياً"}
      footer={
        lines.length > 0 ? (
          <div>
            <div className="mb-3 flex items-end justify-between">
              <span className="text-sm text-ink/55">الإجمالي</span>
              <span className="font-display text-2xl text-ink tabular-nums">
                {moneyWithCurrency(totalMinor)}
              </span>
            </div>
            {error ? (
              <p className="mb-3 rounded-xl bg-sumac/10 px-3 py-2 text-xs font-semibold text-sumac">
                {error}
              </p>
            ) : null}
            <button
              type="button"
              onClick={onSubmit}
              disabled={submitting || !canSubmit}
              className="btn-saffron w-full justify-between"
            >
              <span>
                {submitting
                  ? "جارٍ إرسال الطلب…"
                  : channel === "DELIVERY"
                    ? "الدفع عبر جوّال باي وإرسال الطلب"
                    : "تأكيد وإرسال الطلب"}
              </span>
              <ArrowLeft className="h-4 w-4" />
            </button>
            {!canSubmit ? (
              <p className="mt-2 text-center text-[11px] text-sumac">
                {channel === "DELIVERY"
                  ? "أكمل بيانات التوصيل أولاً"
                  : !tableId || selectedTable?.isOccupied
                    ? "اختر طاولة متاحة أولاً"
                    : pinCheck.ok
                      ? "أكمل البيانات"
                      : pinCheck.error}
              </p>
            ) : (
              <p className="mt-2 text-center text-[11px] text-ink/40">
                {channel === "DELIVERY"
                  ? "سيتم تحويلك لإتمام الدفع عبر جوّال باي."
                  : "لن يتم خصم أي مبلغ الآن — الكاشير سيراجع طلبك ويؤكده."}
              </p>
            )}
          </div>
        ) : null
      }
    >
      {lines.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-saffron/15">
            <ShoppingBag className="h-7 w-7 text-saffron" />
          </span>
          <div>
            <p className="font-display text-xl">السلة فارغة</p>
            <p className="mt-1 text-xs text-ink/50">أضف بعض الأصناف من القائمة لتظهر هنا.</p>
          </div>
          <button type="button" onClick={onClose} className="btn-ink btn-sm">
            تصفح القائمة
          </button>
        </div>
      ) : (
        <div className="px-5 py-4">
          <ul className="divide-y divide-ink/8">
            {lines.map((line) => (
              <li key={line.key} className="flex gap-3 py-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-smoke">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={line.imageUrl ?? DEFAULT_ITEM_IMAGE}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{line.name}</p>
                      {line.options.length > 0 ? (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-ink/50">
                          {line.options.map((option) => option.name).join(" · ")}
                        </p>
                      ) : null}
                      {line.note ? (
                        <p className="mt-1 text-[11px] text-sumac">«{line.note}»</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(line.key)}
                      aria-label={`حذف ${line.name}`}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink/35 transition hover:bg-sumac/10 hover:text-sumac"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <QtyStepper
                      size="sm"
                      value={line.quantity}
                      onChange={(quantity) => onQuantity(line.key, quantity)}
                    />
                    <span className="text-sm font-bold tabular-nums">
                      {money(line.unitPriceMinor * line.quantity)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {!isAddingToExisting ? (
            <div className="mt-2 border-t border-dashed border-ink/15 pt-5">
              <h3 className="mb-3 text-base">نوع الطلب</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChannelChange("DINE_IN")}
                  className={
                    channel === "DINE_IN"
                      ? "flex items-center justify-center gap-2 rounded-xl bg-ink py-3 text-xs font-bold text-toum shadow-md"
                      : "flex items-center justify-center gap-2 rounded-xl border border-ink/12 bg-white/70 py-3 text-xs font-semibold text-ink/65 hover:border-ink/30"
                  }
                >
                  <Utensils className="h-4 w-4" /> داخل المطعم (طاولة)
                </button>
                <button
                  type="button"
                  onClick={() => onChannelChange("DELIVERY")}
                  className={
                    channel === "DELIVERY"
                      ? "flex items-center justify-center gap-2 rounded-xl bg-ink py-3 text-xs font-bold text-toum shadow-md"
                      : "flex items-center justify-center gap-2 rounded-xl border border-ink/12 bg-white/70 py-3 text-xs font-semibold text-ink/65 hover:border-ink/30"
                  }
                >
                  <Truck className="h-4 w-4" /> توصيل (دليفري)
                </button>
              </div>
            </div>
          ) : null}

          {channel === "DELIVERY" && !isAddingToExisting ? (
            <div className="mt-5 space-y-3 border-t border-dashed border-ink/15 pt-5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-base">بيانات التوصيل</h3>
                <span className="text-[11px] text-ink/45">الدفع المسبق عبر جوّال باي</span>
              </div>
              <div>
                <label htmlFor="delivery-name" className="mb-1 block text-xs font-bold">
                  اسم المستلم
                </label>
                <input
                  id="delivery-name"
                  value={deliveryName}
                  onChange={(e) => onDeliveryNameChange(e.target.value)}
                  maxLength={120}
                  placeholder="الاسم الكامل"
                  className="field text-xs"
                />
              </div>
              <div>
                <label htmlFor="delivery-phone" className="mb-1 block text-xs font-bold">
                  رقم الجوال
                </label>
                <input
                  id="delivery-phone"
                  type="tel"
                  dir="ltr"
                  value={deliveryPhone}
                  onChange={(e) => onDeliveryPhoneChange(e.target.value)}
                  maxLength={40}
                  placeholder="059xxxxxxx"
                  className="field text-left text-xs"
                />
              </div>
              <div>
                <label htmlFor="delivery-address" className="mb-1 block text-xs font-bold">
                  عنوان التوصيل
                </label>
                <textarea
                  id="delivery-address"
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => onDeliveryAddressChange(e.target.value)}
                  maxLength={300}
                  placeholder="الحي، الشارع، أقرب معلم…"
                  className="field resize-none text-xs"
                />
              </div>
            </div>
          ) : (
            <div className="mt-2 border-t border-dashed border-ink/15 pt-5">
              <div className="mb-3 flex items-baseline justify-between">
                <h3 className="text-base">رقم الطاولة</h3>
                <span className="text-[11px] text-ink/45">أين نجلس طلبك؟</span>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-7">
                {tables.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    disabled={table.isOccupied}
                    onClick={() => onTableChange(table.id)}
                    className={
                      table.isOccupied
                        ? "relative cursor-not-allowed rounded-xl border border-ink/8 bg-ink/5 py-2.5 text-sm font-semibold text-ink/30"
                        : tableId === table.id
                          ? "relative rounded-xl bg-ink py-3 text-sm font-bold text-toum shadow-lg"
                          : "rounded-xl border border-ink/12 bg-white/70 py-3 text-sm font-semibold text-ink/70 transition hover:border-ink/30 hover:text-ink"
                    }
                  >
                    {tableId === table.id && !table.isOccupied ? (
                      <Check className="absolute right-1 top-1 h-3 w-3 text-saffron" strokeWidth={3} />
                    ) : null}
                    <span className="block tabular-nums">{num(table.number)}</span>
                    {table.isOccupied ? (
                      <span className="mt-0.5 block text-[9px] font-bold text-sumac/75">مشغولة</span>
                    ) : null}
                  </button>
                ))}
              </div>

              {!isAddingToExisting ? (
                <div className="mt-5 rounded-2xl border border-ink/10 bg-white/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="table-pin" className="inline-flex items-center gap-1.5 text-sm font-bold">
                      <Lock className="h-3.5 w-3.5 text-sumac" /> رمز الطاولة السري (4 أرقام)
                    </label>
                    <span className="text-[10px] text-ink/45">للعودة لطلبك لاحقاً</span>
                  </div>
                  <input
                    id="table-pin"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={4}
                    value={tablePin}
                    onChange={(e) => onTablePinChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="مثال: 4829"
                    className="field mt-2 text-center font-display text-xl tracking-[0.4em] tabular-nums"
                  />
                  {tablePin.length > 0 && !pinCheck.ok ? (
                    <p className="mt-1.5 text-[11px] font-semibold text-sumac">{pinCheck.error}</p>
                  ) : (
                    <p className="mt-1.5 text-[10px] text-ink/45">
                      أدخل 4 أرقام غير متتالية أو متكررة (مثل 1234 أو 1111) لحماية جلسة طاولتك.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          )}

          <div className="mt-6">
            <label htmlFor="order-note" className="mb-2 block text-base font-bold">
              ملاحظة عامة
            </label>
            <textarea
              id="order-note"
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
              rows={2}
              maxLength={500}
              placeholder="أي طلبات خاصة للطلب كاملاً؟"
              className="field resize-none"
            />
          </div>

          <div className="mt-5 rounded-2xl bg-white/60 px-4 py-3 text-[11px] leading-relaxed text-ink/50">
            بعد الإرسال سيظهر طلبك للكاشير ليؤكده، وستتابع حالته مباشرة من صفحة الطلب.
          </div>
        </div>
      )}
    </Sheet>
  );
}

export function OrderSuccess({
  orderNumber,
  token,
  deliveryPin,
  onNewOrder
}: {
  orderNumber: number;
  token: string;
  deliveryPin?: string;
  onNewOrder: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/70 px-5 backdrop-blur-sm">
      <div className="animate-pop w-full max-w-sm overflow-hidden rounded-[2rem] bg-toum shadow-2xl">
        <div className="dot-grid bg-ink px-6 py-8 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-parsley text-toum">
            <Check className="h-8 w-8" strokeWidth={3} />
          </span>
          <p className="mt-4 text-sm text-toum/60">تم إرسال طلبك بنجاح</p>
          <p className="font-display text-4xl text-toum">
            طلب رقم <span className="text-saffron tabular-nums">{num(orderNumber)}</span>
          </p>
          {deliveryPin ? (
            <p className="mt-2 text-xs font-bold text-toum">
              رمز متابعة التوصيل: <span className="text-saffron tabular-nums">{deliveryPin}</span> (احتفظ به لتتبع الطلب)
            </p>
          ) : null}
          <p className="mt-2 text-xs text-toum/55">
            بانتظار تأكيد الكاشير — يمكنك متابعة الحالة لحظة بلحظة.
          </p>
        </div>
        <div className="space-y-3 p-5">
          <a href={`/order/${token}`} className="btn-saffron w-full">
            تتبع الطلب الآن
          </a>
          <button type="button" onClick={onNewOrder} className="btn-ghost w-full">
            العودة إلى القائمة
          </button>
        </div>
      </div>
    </div>
  );
}
