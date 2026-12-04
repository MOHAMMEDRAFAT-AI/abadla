"use client";

import { Trash2, ShoppingBag, ArrowLeft, Check } from "lucide-react";
import type { CartLine, TableView } from "@/modules/catalog/types";
import { money, moneyWithCurrency, num } from "@/lib/money";
import { DEFAULT_ITEM_IMAGE } from "@/lib/constants";
import { QtyStepper, Sheet } from "@/components/ui";

export function CartSheet({
  open,
  onClose,
  lines,
  tables,
  tableId,
  onTableChange,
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
  tableId: string;
  onTableChange: (id: string) => void;
  note: string;
  onNoteChange: (note: string) => void;
  onQuantity: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  totalMinor: number;
}) {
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
              disabled={submitting || !tableId}
              className="btn-saffron w-full justify-between"
            >
              <span>{submitting ? "جارٍ إرسال الطلب…" : "تأكيد وإرسال الطلب"}</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
            {!tableId ? (
              <p className="mt-2 text-center text-[11px] text-sumac">اختر رقم الطاولة أولاً</p>
            ) : (
              <p className="mt-2 text-center text-[11px] text-ink/40">
                لن يتم خصم أي مبلغ الآن — الكاشير سيراجع طلبك ويؤكده.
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
                  onClick={() => onTableChange(table.id)}
                  className={
                    tableId === table.id
                      ? "relative rounded-xl bg-ink py-3 text-sm font-bold text-toum shadow-lg"
                      : "rounded-xl border border-ink/12 bg-white/70 py-3 text-sm font-semibold text-ink/70 transition hover:border-ink/30 hover:text-ink"
                  }
                >
                  {tableId === table.id ? (
                    <Check className="absolute right-1 top-1 h-3 w-3 text-saffron" strokeWidth={3} />
                  ) : null}
                  <span className="tabular-nums">{num(table.number)}</span>
                </button>
              ))}
            </div>
          </div>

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
  onNewOrder
}: {
  orderNumber: number;
  token: string;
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
