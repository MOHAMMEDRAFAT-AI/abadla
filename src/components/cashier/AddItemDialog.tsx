"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowRight, Check, Plus, Search } from "lucide-react";
import type { CategoryView, MenuItemView } from "@/modules/catalog/types";
import type { EditableLine } from "@/modules/billing/types";
import { money, moneyWithCurrency, num } from "@/lib/money";
import { DEFAULT_ITEM_IMAGE } from "@/lib/constants";
import { QtyStepper, Sheet } from "@/components/ui";

export function AddItemDialog({
  open,
  menu,
  onClose,
  onAdd
}: {
  open: boolean;
  menu: CategoryView[];
  onClose: () => void;
  onAdd: (line: EditableLine) => void;
}) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState(menu[0]?.id ?? "");
  const [item, setItem] = useState<MenuItemView | null>(null);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setCategoryId(menu[0]?.id ?? "");
    setItem(null);
    setError(null);
  }, [open, menu]);

  useEffect(() => {
    if (!item) return;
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
  }, [item]);

  const filtered = useMemo(() => {
    const term = search.trim();
    return menu
      .flatMap((category) => category.items)
      .filter((entry) => {
        if (term) return entry.name.includes(term);
        return entry.categoryId === categoryId;
      });
  }, [menu, categoryId, search]);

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
      setError("هذا الصنف غير متاح");
      return;
    }
    for (const group of item.optionGroups) {
      if ((selected[group.id] ?? []).length < group.minSelect) {
        setError(`اختر ${group.name}`);
        return;
      }
    }
    const cleanNote = note.trim();
    const optionIds = chosenOptions.map((option) => option.id).sort();
    onAdd({
      key: `c-${item.id}-${optionIds.join(",")}-${cleanNote}-${Date.now()}`,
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
      title={item ? item.name : "إضافة صنف إلى الفاتورة"}
      subtitle={
        item ? item.description ?? "خصّص الصنف ثم أضفه" : "اختر من قائمة الطعام — تُحتسب الأسعار على الخادم"
      }
      footer={
        item ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setItem(null)}
              className="btn-ghost btn-sm"
              aria-label="رجوع"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <QtyStepper value={quantity} onChange={setQuantity} />
            <button type="button" onClick={commit} className="btn-saffron flex-1 justify-between">
              <span>أضف إلى الفاتورة</span>
              <span className="tabular-nums">{moneyWithCurrency(unitPrice * quantity)}</span>
            </button>
          </div>
        ) : null
      }
    >
      {item ? (
        <div className="px-5 py-4">
          <div className="mb-4 flex gap-3 rounded-2xl border border-ink/10 bg-white/60 p-3">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-smoke">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.imageUrl ?? DEFAULT_ITEM_IMAGE}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex-1 text-xs text-ink/55">
              <p className="text-sm font-bold text-ink">{item.name}</p>
              <p className="mt-1 leading-relaxed">{item.description}</p>
              <p className="mt-1 font-bold text-ink tabular-nums">
                {moneyWithCurrency(item.basePriceMinor)}
              </p>
            </div>
          </div>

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

          <label htmlFor="cashier-item-note" className="mb-1.5 block text-xs font-bold">
            ملاحظة الصنف
          </label>
          <textarea
            id="cashier-item-note"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="field resize-none text-xs"
            placeholder="مثال: بدون بصل، صوص حار على الجانب…"
          />
          {error ? (
            <p className="mt-2 rounded-lg bg-sumac/10 px-3 py-2 text-[11px] font-semibold text-sumac">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="px-4 py-4">
          <div className="relative mb-3">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/30" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث عن صنف…"
              className="field pr-9 text-xs"
            />
          </div>

          {!search ? (
            <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
              {menu.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setCategoryId(category.id)}
                  className={clsx(
                    "shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition",
                    categoryId === category.id
                      ? "bg-ink text-toum"
                      : "border border-ink/10 bg-white/60 text-ink/55 hover:text-ink"
                  )}
                >
                  {category.name}
                </button>
              ))}
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2">
            {filtered.map((entry) => (
              <button
                key={entry.id}
                type="button"
                disabled={!entry.isAvailable}
                onClick={() => {
                  if (entry.optionGroups.length === 0) {
                    onAdd({
                      key: `c-${entry.id}--${Date.now()}`,
                      menuItemId: entry.id,
                      name: entry.name,
                      imageUrl: entry.imageUrl,
                      unitPriceMinor: entry.basePriceMinor,
                      quantity: 1,
                      note: "",
                      options: [],
                      source: "CASHIER_ADDED"
                    });
                    onClose();
                  } else {
                    setItem(entry);
                  }
                }}
                className="flex items-center gap-2.5 rounded-xl border border-ink/10 bg-white/70 p-2 text-right transition hover:border-saffron/50 disabled:opacity-40"
              >
                <span className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-smoke">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={entry.imageUrl ?? DEFAULT_ITEM_IMAGE}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold">{entry.name}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink/45">
                    <span className="tabular-nums">{moneyWithCurrency(entry.basePriceMinor)}</span>
                    {entry.optionGroups.length > 0 ? <span>· خيارات</span> : null}
                  </span>
                </span>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-saffron/15 text-ink">
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink/40">لا توجد أصناف مطابقة</p>
          ) : null}
          <p className="mt-3 text-center text-[10px] text-ink/30">
            {num(filtered.length)} صنف متاح للإضافة
          </p>
        </div>
      )}
    </Sheet>
  );
}
