"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Check, Flame } from "lucide-react";
import type { CartLine, MenuItemView } from "@/modules/catalog/types";
import { money, moneyWithCurrency } from "@/lib/money";
import { DEFAULT_ITEM_IMAGE } from "@/lib/constants";
import { QtyStepper, Sheet } from "@/components/ui";

export function ItemSheet({
  item,
  open,
  onClose,
  onAdd
}: {
  item: MenuItemView | null;
  open: boolean;
  onClose: () => void;
  onAdd: (line: CartLine) => void;
}) {
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item || !open) return;
    const initial: Record<string, string[]> = {};
    for (const group of item.optionGroups) {
      if (group.isRequired && group.maxSelect === 1) {
        const first = group.options.find((option) => option.isAvailable);
        if (first) initial[group.id] = [first.id];
      }
    }
    setSelected(initial);
    setQuantity(1);
    setNote("");
    setError(null);
  }, [item, open]);

  const chosenOptions = useMemo(() => {
    if (!item) return [];
    return item.optionGroups.flatMap((group) =>
      group.options
        .filter((option) => (selected[group.id] ?? []).includes(option.id))
        .map((option) => ({
          id: option.id,
          name: option.name,
          groupName: group.name,
          priceDeltaMinor: option.priceDeltaMinor
        }))
    );
  }, [item, selected]);

  const unitPrice = useMemo(() => {
    if (!item) return 0;
    return item.basePriceMinor + chosenOptions.reduce((sum, option) => sum + option.priceDeltaMinor, 0);
  }, [item, chosenOptions]);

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

  function handleAdd() {
    if (!item) return;
    for (const group of item.optionGroups) {
      const count = (selected[group.id] ?? []).length;
      if (count < group.minSelect) {
        setError(`اختر ${group.name} أولاً`);
        return;
      }
    }
    if (!item.isAvailable) {
      setError("هذا الصنف غير متاح حالياً");
      return;
    }

    const optionIds = chosenOptions.map((option) => option.id).sort();
    const cleanNote = note.trim();
    onAdd({
      key: `${item.id}|${optionIds.join(",")}|${cleanNote}`,
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      unitPriceMinor: unitPrice,
      quantity,
      note: cleanNote,
      options: chosenOptions
    });
    onClose();
  }

  return (
    <Sheet
      open={open && !!item}
      onClose={onClose}
      title={item?.name ?? ""}
      subtitle={item?.description ?? undefined}
      footer={
        <div className="flex items-center gap-3">
          <QtyStepper value={quantity} onChange={setQuantity} />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!item?.isAvailable}
            className="btn-saffron flex-1 justify-between"
          >
            <span>أضف إلى السلة</span>
            <span className="tabular-nums">{moneyWithCurrency(unitPrice * quantity)}</span>
          </button>
        </div>
      }
    >
      {item ? (
        <div>
          <div className="relative h-44 w-full overflow-hidden bg-smoke sm:h-52">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.imageUrl ?? DEFAULT_ITEM_IMAGE}
              alt={item.name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-toum to-transparent" />
            <div className="absolute bottom-3 right-4 flex items-center gap-2">
              <span className="chip border-saffron/40 bg-saffron/20 text-ink">
                <Flame className="h-3.5 w-3.5" /> طازج
              </span>
              <span className="chip bg-ink/80 text-toum">
                {moneyWithCurrency(item.basePriceMinor)} الأساسي
              </span>
            </div>
          </div>

          <div className="space-y-6 px-5 py-5">
            {item.optionGroups.map((group) => (
              <fieldset key={group.id}>
                <legend className="mb-2 flex w-full items-center justify-between">
                  <span className="text-sm font-bold text-ink">{group.name}</span>
                  <span className="text-[11px] text-ink/45">
                    {group.isRequired
                      ? "مطلوب"
                      : group.maxSelect > 1
                        ? `حتى ${group.maxSelect} خيارات`
                        : "اختياري"}
                  </span>
                </legend>
                <div className="grid gap-2">
                  {group.options.map((option) => {
                    const active = (selected[group.id] ?? []).includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={!option.isAvailable}
                        onClick={() => toggle(group.id, option.id, group.maxSelect)}
                        className={clsx(
                          "flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm transition",
                          active
                            ? "border-saffron bg-saffron/12 text-ink"
                            : "border-ink/10 bg-white/60 text-ink/75 hover:border-ink/25",
                          !option.isAvailable && "cursor-not-allowed opacity-40"
                        )}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={clsx(
                              "grid h-5 w-5 place-items-center border transition",
                              group.maxSelect === 1 ? "rounded-full" : "rounded-md",
                              active
                                ? "border-saffron bg-saffron text-ink"
                                : "border-ink/25 bg-white"
                            )}
                          >
                            {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                          </span>
                          <span className="font-medium">{option.name}</span>
                          {!option.isAvailable ? (
                            <span className="text-[10px] text-sumac">غير متاح</span>
                          ) : null}
                        </span>
                        <span className="tabular-nums text-xs text-ink/55">
                          {option.priceDeltaMinor === 0
                            ? "مجاناً"
                            : `+ ${money(option.priceDeltaMinor)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div>
              <label htmlFor="item-note" className="mb-2 block text-sm font-bold">
                ملاحظة على الصنف
              </label>
              <textarea
                id="item-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={200}
                placeholder="مثال: بدون مخلل، صوص حار زيادة…"
                className="field resize-none"
              />
            </div>

            {error ? (
              <p className="rounded-xl bg-sumac/10 px-3 py-2 text-xs font-medium text-sumac">
                {error}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
