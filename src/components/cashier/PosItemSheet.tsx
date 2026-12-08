"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Check, ImageOff } from "lucide-react";
import type { MenuItemView } from "@/modules/catalog/types";
import type { EditableLine } from "@/modules/billing/types";
import { money, moneyWithCurrency } from "@/lib/money";
import { DEFAULT_ITEM_IMAGE } from "@/lib/constants";
import { QtyStepper, Sheet } from "@/components/ui";

/** نافذة تخصيص صنف داخل نقطة البيع — تدعم الإضافة والتعديل مع الخيارات والملاحظة. */
export function PosItemSheet({
  open,
  item,
  initialLine,
  onClose,
  onConfirm
}: {
  open: boolean;
  item: MenuItemView | null;
  initialLine?: EditableLine | null;
  onClose: () => void;
  onConfirm: (line: EditableLine) => void;
}) {
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    const initial: Record<string, string[]> = {};
    for (const group of item.optionGroups) {
      const fromLine = (initialLine?.options ?? [])
        .filter((option) => group.options.some((entry) => entry.id === option.optionId))
        .map((option) => option.optionId as string);
      if (fromLine.length > 0) {
        initial[group.id] = fromLine;
      } else if (group.isRequired && group.maxSelect === 1) {
        const first = group.options.find((option) => option.isAvailable);
        if (first) initial[group.id] = [first.id];
      }
    }
    setSelected(initial);
    setQuantity(initialLine?.quantity ?? 1);
    setNote(initialLine?.note ?? "");
    setError(null);
  }, [open, item, initialLine]);

  const chosenOptions = useMemo(() => {
    if (!item) return [];
    return item.optionGroups.flatMap((group) =>
      group.options
        .filter((option) => (selected[group.id] ?? []).includes(option.id))
        .map((option) => ({
          id: option.id,
          optionId: option.id,
          name: option.name,
          groupName: group.name,
          priceDeltaMinor: option.priceDeltaMinor
        }))
    );
  }, [item, selected]);

  const unitPrice = item
    ? item.basePriceMinor + chosenOptions.reduce((sum, option) => sum + option.priceDeltaMinor, 0)
    : 0;

  function toggle(groupId: string, optionId: string, maxSelect: number) {
    setSelected((current) => {
      const groupSelection = current[groupId] ?? [];
      if (maxSelect === 1) return { ...current, [groupId]: [optionId] };
      if (groupSelection.includes(optionId)) {
        return { ...current, [groupId]: groupSelection.filter((id) => id !== optionId) };
      }
      if (groupSelection.length >= maxSelect) return current;
      return { ...current, [groupId]: [...groupSelection, optionId] };
    });
  }

  function commit() {
    if (!item) return;
    if (!item.isAvailable) {
      setError("هذا الصنف غير متاح حالياً");
      return;
    }
    for (const group of item.optionGroups) {
      if ((selected[group.id] ?? []).length < group.minSelect) {
        setError(`اختر ${group.name}`);
        return;
      }
    }
    const cleanNote = note.trim().slice(0, 200);
    const optionIds = chosenOptions.map((option) => option.id).sort();
    onConfirm({
      key:
        initialLine?.key ??
        `c-${item.id}-${optionIds.join(",")}-${cleanNote}-${Date.now()}`,
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      unitPriceMinor: unitPrice,
      quantity,
      note: cleanNote,
      options: chosenOptions,
      source: "CASHIER_ADDED"
    });
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={item?.name ?? "تخصيص الصنف"}
      subtitle={initialLine ? "تعديل الصنف في السلة" : "اختر الخيارات والكمية ثم أضف إلى السلة"}
      footer={
        <div className="flex items-center gap-3">
          <QtyStepper value={quantity} onChange={setQuantity} />
          <button type="button" onClick={commit} className="btn-saffron flex-1 justify-between">
            <span>{initialLine ? "حفظ التعديل" : "أضف إلى السلة"}</span>
            <span className="tabular-nums">{moneyWithCurrency(unitPrice * quantity)}</span>
          </button>
        </div>
      }
    >
      {item ? (
        <div className="px-5 py-4">
          <div className="mb-4 flex gap-3 rounded-2xl border border-ink/10 bg-white/60 p-3">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-smoke">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="grid h-full w-full place-items-center text-ink/25">
                  <ImageOff className="h-6 w-6" />
                </span>
              )}
            </div>
            <div className="flex-1 text-xs text-ink/55">
              <p className="text-base font-bold text-ink">{item.name}</p>
              {item.description ? (
                <p className="mt-1 leading-relaxed">{item.description}</p>
              ) : null}
              <p className="mt-1 font-bold text-ink tabular-nums">
                {moneyWithCurrency(item.basePriceMinor)}
              </p>
            </div>
          </div>

          {item.optionGroups.length === 0 ? (
            <p className="rounded-xl bg-toum/60 px-3 py-2 text-[11px] text-ink/50">
              لا توجد خيارات لهذا الصنف — حدّد الكمية فقط.
            </p>
          ) : null}

          {item.optionGroups.map((group) => (
            <fieldset key={group.id} className="mb-4">
              <legend className="mb-2 flex w-full items-center justify-between">
                <span className="text-sm font-bold">{group.name}</span>
                <span className="text-[10px] text-ink/40">
                  {group.isRequired ? "مطلوب" : "اختياري"}
                </span>
              </legend>
              <div className="grid gap-1.5">
                {group.options.map((option) => {
                  const active = (selected[group.id] ?? []).includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={!option.isAvailable}
                      onClick={() => toggle(group.id, option.id, group.maxSelect)}
                      className={clsx(
                        "flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs transition",
                        active
                          ? "border-saffron bg-saffron/10"
                          : "border-ink/10 bg-white/60 hover:border-ink/25",
                        !option.isAvailable && "opacity-40"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={clsx(
                            "grid h-4 w-4 place-items-center border",
                            group.maxSelect === 1 ? "rounded-full" : "rounded",
                            active ? "border-saffron bg-saffron text-ink" : "border-ink/25"
                          )}
                        >
                          {active ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                        </span>
                        {option.name}
                      </span>
                      <span className="tabular-nums text-ink/45">
                        {option.priceDeltaMinor === 0 ? "مجاناً" : `+ ${money(option.priceDeltaMinor)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}

          <label htmlFor="pos-item-note" className="mb-1.5 block text-xs font-bold">
            ملاحظة الصنف
          </label>
          <textarea
            id="pos-item-note"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={200}
            className="field resize-none text-xs"
            placeholder="مثال: بدون بصل، صوص حار على الجانب…"
          />
          {error ? (
            <p className="mt-2 rounded-lg bg-sumac/10 px-3 py-2 text-[11px] font-semibold text-sumac">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}
