"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import clsx from "clsx";
import {
  Check,
  Eye,
  EyeOff,
  FolderPlus,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  Utensils
} from "lucide-react";
import { DEFAULT_ITEM_IMAGE, MENU_IMAGE_OPTIONS } from "@/lib/constants";
import { CURRENCY, money, moneyWithCurrency, num } from "@/lib/money";
import { Sheet } from "@/components/ui";

type ManagedItem = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceMinor: number;
  isAvailable: boolean;
  isActive: boolean;
  categoryId: string;
  categoryName: string;
  optionsCount: number;
};

type CategoryOption = { id: string; name: string };

type ItemPayload = {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
  isAvailable: boolean;
  isActive: boolean;
  categoryId: string;
  imageUrl: string | null;
};

function ImagePicker({
  value,
  onChange,
  onUpload,
  uploading
}: {
  value: string;
  onChange: (value: string) => void;
  onUpload: (file: File) => void;
  uploading: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-ink/10 bg-smoke">
          <img
            src={value || DEFAULT_ITEM_IMAGE}
            alt=""
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <label
            className={clsx(
              "btn-ghost btn-sm cursor-pointer",
              uploading && "pointer-events-none opacity-50"
            )}
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" />
            )}
            {uploading ? "جارٍ رفع الصورة…" : "رفع صورة من الجهاز"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) onUpload(file);
              }}
            />
          </label>
          <p className="mt-1 text-[10px] text-ink/35">
            JPG أو PNG أو WEBP أو GIF — حتى 4 ميغابايت
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {MENU_IMAGE_OPTIONS.map((option) => (
          <button
            key={option.src}
            type="button"
            onClick={() => onChange(option.src)}
            className={clsx(
              "relative overflow-hidden rounded-xl border-2 transition",
              value === option.src
                ? "border-saffron"
                : "border-transparent hover:border-ink/20"
            )}
          >
            <img src={option.src} alt={option.label} className="h-14 w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-ink/70 py-0.5 text-center text-[9px] font-semibold text-toum">
              {option.label}
            </span>
          </button>
        ))}
      </div>

      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={500}
        placeholder="أو الصق رابط صورة…"
        className="field text-xs"
      />
    </div>
  );
}

export function MenuManager({
  items: initialItems,
  categories: initialCategories
}: {
  items: ManagedItem[];
  categories: CategoryOption[];
}) {
  const [items, setItems] = useState(initialItems);
  const [categories, setCategories] = useState(initialCategories);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [editing, setEditing] = useState<ManagedItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editImage, setEditImage] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editAvailable, setEditAvailable] = useState(true);
  const [editActive, setEditActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [uploadingEdit, setUploadingEdit] = useState(false);

  const [itemOpen, setItemOpen] = useState(false);
  const [newCategoryId, setNewCategoryId] = useState(initialCategories[0]?.id ?? "");
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newImage, setNewImage] = useState(DEFAULT_ITEM_IMAGE);
  const [newAvailable, setNewAvailable] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [uploadingNew, setUploadingNew] = useState(false);

  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const filtered = items.filter((item) => {
    if (categoryId !== "all" && item.categoryId !== categoryId) return false;
    const term = search.trim();
    if (!term) return true;
    return item.name.includes(term) || item.categoryName.includes(term);
  });

  const hiddenCount = items.filter((item) => !item.isActive).length;
  const soldOutCount = items.filter((item) => item.isAvailable === false).length;

  function flash(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2600);
  }

  async function patchItem(
    item: ManagedItem,
    payload: Record<string, unknown>,
    successMessage: string
  ) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/cashier/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: ItemPayload;
      };
      if (!response.ok || !result.ok || !result.data) {
        throw new Error(result.error ?? "تعذّر تحديث الصنف");
      }
      const data = result.data;
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                name: data.name,
                description: data.description,
                imageUrl: data.imageUrl,
                priceMinor: data.priceMinor,
                isAvailable: data.isAvailable,
                isActive: data.isActive,
                categoryId: data.categoryId,
                categoryName:
                  categories.find((category) => category.id === data.categoryId)?.name ??
                  entry.categoryName
              }
            : entry
        )
      );
      flash(successMessage);
    } catch (error) {
      flash(error instanceof Error ? error.message : "تعذّر تحديث الصنف");
    } finally {
      setBusyId(null);
    }
  }

  function toggleVisibility(item: ManagedItem) {
    void patchItem(
      item,
      { isActive: !item.isActive },
      item.isActive ? `تم إخفاء «${item.name}»` : `أصبح «${item.name}» ظاهراً`
    );
  }

  function toggleAvailability(item: ManagedItem) {
    void patchItem(
      item,
      { isAvailable: !item.isAvailable },
      item.isAvailable ? `تم وضع «${item.name}» كغير متوفر` : `أصبح «${item.name}» متوفراً`
    );
  }

  async function uploadImage(file: File, target: "edit" | "new") {
    if (target === "edit") setUploadingEdit(true);
    else setUploadingNew(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/cashier/uploads", { method: "POST", body: form });
      const result = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { url: string };
      };
      if (!response.ok || !result.ok || !result.data) {
        throw new Error(result.error ?? "تعذّر رفع الصورة");
      }
      if (target === "edit") setEditImage(result.data.url);
      else setNewImage(result.data.url);
      flash("تم رفع الصورة — احفظ التعديلات لتطبيقها");
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذّر رفع الصورة";
      if (target === "edit") setEditError(message);
      else setCreateError(message);
    } finally {
      if (target === "edit") setUploadingEdit(false);
      else setUploadingNew(false);
    }
  }

  function openEdit(item: ManagedItem) {
    setEditing(item);
    setEditName(item.name);
    setEditDescription(item.description ?? "");
    setEditPrice((item.priceMinor / 100).toFixed(2));
    setEditImage(item.imageUrl ?? DEFAULT_ITEM_IMAGE);
    setEditCategoryId(item.categoryId);
    setEditAvailable(item.isAvailable);
    setEditActive(item.isActive);
    setEditError(null);
  }

  async function saveEdit() {
    if (!editing || saving) return;
    const value = Number(editPrice);
    if (editName.trim().length < 2) {
      setEditError("اسم الصنف قصير جداً");
      return;
    }
    if (!Number.isFinite(value) || value < 0) {
      setEditError("أدخل سعراً صالحاً");
      return;
    }
    const priceMinor = Math.round(value * 100);
    setSaving(true);
    setEditError(null);
    try {
      const response = await fetch(`/api/cashier/menu/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim() || null,
          priceMinor,
          imageUrl: editImage.trim() || null,
          categoryId: editCategoryId,
          isAvailable: editAvailable,
          isActive: editActive
        })
      });
      const result = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: ItemPayload;
      };
      if (!response.ok || !result.ok || !result.data) {
        throw new Error(result.error ?? "تعذّر حفظ التعديلات");
      }
      const data = result.data;
      setItems((current) =>
        current.map((entry) =>
          entry.id === editing.id
            ? {
                ...entry,
                name: data.name,
                description: data.description,
                imageUrl: data.imageUrl,
                priceMinor: data.priceMinor,
                isAvailable: data.isAvailable,
                isActive: data.isActive,
                categoryId: data.categoryId,
                categoryName:
                  categories.find((category) => category.id === data.categoryId)?.name ??
                  entry.categoryName
              }
            : entry
        )
      );
      flash(`تم تحديث «${data.name}»`);
      setEditing(null);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "تعذّر حفظ التعديلات");
    } finally {
      setSaving(false);
    }
  }

  async function createItem() {
    if (creating) return;
    const value = Number(newPrice);
    if (!newCategoryId) {
      setCreateError("اختر القسم أولاً");
      return;
    }
    if (newName.trim().length < 2) {
      setCreateError("اسم الصنف قصير جداً");
      return;
    }
    if (!Number.isFinite(value) || value < 0) {
      setCreateError("أدخل سعراً صالحاً");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const response = await fetch("/api/cashier/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: newCategoryId,
          name: newName.trim(),
          description: newDescription.trim() || null,
          priceMinor: Math.round(value * 100),
          imageUrl: newImage.trim() || null,
          isAvailable: newAvailable,
          isActive: true
        })
      });
      const result = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: ItemPayload;
      };
      if (!response.ok || !result.ok || !result.data) {
        throw new Error(result.error ?? "تعذّر إضافة الصنف");
      }
      const category = categories.find((entry) => entry.id === newCategoryId);
      setItems((current) => [
        ...current,
        {
          id: result.data!.id,
          name: result.data!.name,
          description: result.data!.description,
          imageUrl: result.data!.imageUrl,
          priceMinor: result.data!.priceMinor,
          isAvailable: result.data!.isAvailable,
          isActive: result.data!.isActive,
          categoryId: result.data!.categoryId,
          categoryName: category?.name ?? "بدون قسم",
          optionsCount: 0
        }
      ]);
      flash(`أُضيف «${result.data.name}» إلى القائمة`);
      setItemOpen(false);
      setNewName("");
      setNewDescription("");
      setNewPrice("");
      setNewImage(DEFAULT_ITEM_IMAGE);
      setNewAvailable(true);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "تعذّر إضافة الصنف");
    } finally {
      setCreating(false);
    }
  }

  async function createCategory() {
    if (creatingCategory) return;
    if (categoryName.trim().length < 2) {
      setCategoryError("اسم القسم قصير جداً");
      return;
    }
    setCreatingCategory(true);
    setCategoryError(null);
    try {
      const response = await fetch("/api/cashier/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: categoryName.trim(),
          description: categoryDescription.trim() || null
        })
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { id: string; name: string };
      };
      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error ?? "تعذّر إضافة القسم");
      }
      setCategories((current) => [...current, payload.data!]);
      setNewCategoryId(payload.data.id);
      flash(`أُضيف قسم «${payload.data.name}»`);
      setCategoryOpen(false);
      setCategoryName("");
      setCategoryDescription("");
    } catch (error) {
      setCategoryError(error instanceof Error ? error.message : "تعذّر إضافة القسم");
    } finally {
      setCreatingCategory(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-sumac">إدارة كاملة</p>
          <h1 className="mt-0.5 text-3xl sm:text-4xl">قائمة الطعام</h1>
          <p className="mt-1 text-[11px] text-ink/40">
            المدير والكاشير يضيفان الأصناف ويعدّلان الأسعار والصور ويخفيان ما لا يتوفر.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">{num(items.length)} صنف</span>
          <span className="chip border-sumac/25 bg-sumac/10 text-sumac">
            {num(hiddenCount)} مخفي
          </span>
          <span className="chip border-saffron/30 bg-saffron/10 text-[#8a5a05]">
            {num(soldOutCount)} نفد
          </span>
          <button type="button" onClick={() => setCategoryOpen(true)} className="btn-ghost btn-sm">
            <FolderPlus className="h-3.5 w-3.5" /> قسم
          </button>
          <button
            type="button"
            onClick={() => {
              setNewCategoryId(categoryId === "all" ? categories[0]?.id ?? "" : categoryId);
              setItemOpen(true);
            }}
            className="btn-saffron btn-sm"
          >
            <Plus className="h-3.5 w-3.5" /> صنف جديد
          </button>
        </div>
      </div>

      <div className="surface mt-5 overflow-hidden bg-white/80">
        <div className="flex flex-col gap-2 border-b border-ink/10 p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/30" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث باسم الصنف…"
              className="field py-2.5 pr-9 text-xs"
            />
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setCategoryId("all")}
              className={clsx(
                "shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition",
                categoryId === "all"
                  ? "bg-ink text-toum"
                  : "border border-ink/10 bg-white/60 text-ink/55 hover:text-ink"
              )}
            >
              الكل
            </button>
            {categories.map((category) => (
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
        </div>

        <ul className="divide-y divide-ink/6">
          {filtered.map((item) => (
            <li
              key={item.id}
              className={clsx(
                "flex flex-wrap items-center gap-3 px-3 py-3 transition sm:flex-nowrap",
                (!item.isActive || !item.isAvailable) && "bg-ink/[0.02]"
              )}
            >
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-smoke">
                <img
                  src={item.imageUrl ?? DEFAULT_ITEM_IMAGE}
                  alt=""
                  className={clsx(
                    "h-full w-full object-cover",
                    (!item.isActive || !item.isAvailable) && "grayscale"
                  )}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  {item.name}
                  {!item.isActive ? (
                    <span className="rounded-full bg-sumac/10 px-1.5 py-0.5 text-[9px] font-semibold text-sumac">
                      مخفي
                    </span>
                  ) : null}
                  {!item.isAvailable ? (
                    <span className="rounded-full bg-saffron/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#8a5a05]">
                      غير متوفر
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-[10px] text-ink/40">
                  {item.categoryName}
                  {item.optionsCount > 0 ? ` · ${num(item.optionsCount)} مجموعات خيارات` : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openEdit(item)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-ink/10 bg-white px-3 py-2 text-xs font-bold tabular-nums transition hover:border-saffron"
              >
                {moneyWithCurrency(item.priceMinor)}
                <Pencil className="h-3 w-3 text-ink/35" />
              </button>

              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => toggleAvailability(item)}
                aria-label={item.isAvailable ? "وضع كغير متوفر" : "إتاحة الصنف"}
                className={clsx(
                  "rounded-xl px-2.5 py-2 text-[11px] font-semibold transition disabled:opacity-40",
                  item.isAvailable
                    ? "bg-saffron/12 text-[#8a5a05] hover:bg-saffron/20"
                    : "bg-saffron/20 text-[#8a5a05] hover:bg-saffron/30"
                )}
              >
                {item.isAvailable ? "متوفر" : "نفد"}
              </button>

              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => toggleVisibility(item)}
                aria-label={item.isActive ? "إخفاء الصنف" : "إظهار الصنف"}
                className={clsx(
                  "inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition disabled:opacity-40",
                  item.isActive
                    ? "bg-parsley/10 text-parsley hover:bg-parsley/20"
                    : "bg-sumac/10 text-sumac hover:bg-sumac/20"
                )}
              >
                {item.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {item.isActive ? "ظاهر" : "إظهار"}
              </button>
            </li>
          ))}
        </ul>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-14 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-ink/5">
              <Utensils className="h-5 w-5 text-ink/30" />
            </span>
            <p className="text-xs text-ink/45">لا توجد أصناف مطابقة</p>
          </div>
        ) : null}
      </div>

      <p className="mt-3 text-center text-[10px] text-ink/30">
        الأسعار تُحفظ كسجل تاريخي — الفواتير السابقة لا تتأثر بأي تعديل.
      </p>

      {/* تعديل صنف */}
      <Sheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title="تعديل الصنف"
        subtitle={editing ? `${editing.categoryName}` : undefined}
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(null)} className="btn-ghost flex-1">
              إلغاء
            </button>
            <button type="button" onClick={saveEdit} disabled={saving} className="btn-saffron flex-1">
              {saving ? "جارٍ الحفظ…" : "حفظ التعديلات"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 px-5 py-5">
          <div>
            <span className="label mb-1.5 block">صورة الصنف</span>
            <ImagePicker
              value={editImage}
              onChange={setEditImage}
              onUpload={(file) => void uploadImage(file, "edit")}
              uploading={uploadingEdit}
            />
          </div>
          <div>
            <label htmlFor="edit-name" className="label mb-1.5 block">
              اسم الصنف
            </label>
            <input
              id="edit-name"
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
              maxLength={80}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="edit-category" className="label mb-1.5 block">
              القسم
            </label>
            <select
              id="edit-category"
              value={editCategoryId}
              onChange={(event) => setEditCategoryId(event.target.value)}
              className="field"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-price" className="label mb-1.5 block">
              السعر ({CURRENCY})
            </label>
            <input
              id="edit-price"
              type="number"
              min={0}
              step="0.5"
              inputMode="decimal"
              value={editPrice}
              onChange={(event) => setEditPrice(event.target.value)}
              className="field font-bold tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="edit-description" className="label mb-1.5 block">
              الوصف
            </label>
            <textarea
              id="edit-description"
              rows={2}
              maxLength={300}
              value={editDescription}
              onChange={(event) => setEditDescription(event.target.value)}
              className="field resize-none"
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink/10 bg-white/70 px-3 py-2.5 text-xs font-semibold">
              <input
                type="checkbox"
                checked={editAvailable}
                onChange={(event) => setEditAvailable(event.target.checked)}
                className="h-4 w-4 accent-[#E9A93A]"
              />
              متوفر للطلب الآن
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink/10 bg-white/70 px-3 py-2.5 text-xs font-semibold">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(event) => setEditActive(event.target.checked)}
                className="h-4 w-4 accent-[#E9A93A]"
              />
              ظاهر في قائمة الزبون
            </label>
          </div>
          {editError ? (
            <p className="rounded-lg bg-sumac/10 px-3 py-2 text-[11px] font-semibold text-sumac">
              {editError}
            </p>
          ) : null}
          <div className="flex items-start gap-2 rounded-xl bg-saffron/10 px-3 py-2.5 text-[11px] text-ink/60">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron" />
            السعر الحالي: {money(editing?.priceMinor ?? 0)} {CURRENCY} — لن تتأثر الفواتير
            المعتمدة.
          </div>
        </div>
      </Sheet>

      {/* إضافة صنف */}
      <Sheet
        open={itemOpen}
        onClose={() => setItemOpen(false)}
        title="إضافة صنف جديد"
        subtitle="يظهر فوراً في واجهة الزبون عند إتاحته"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setItemOpen(false)} className="btn-ghost flex-1">
              إلغاء
            </button>
            <button
              type="button"
              onClick={createItem}
              disabled={creating}
              className="btn-saffron flex-1"
            >
              {creating ? "جارٍ الإضافة…" : "إضافة الصنف"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 px-5 py-5">
          <div>
            <span className="label mb-1.5 block">صورة الصنف</span>
            <ImagePicker
              value={newImage}
              onChange={setNewImage}
              onUpload={(file) => void uploadImage(file, "new")}
              uploading={uploadingNew}
            />
          </div>
          <div>
            <label htmlFor="new-category" className="label mb-1.5 block">
              القسم
            </label>
            <select
              id="new-category"
              value={newCategoryId}
              onChange={(event) => setNewCategoryId(event.target.value)}
              className="field"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-name" className="label mb-1.5 block">
              اسم الصنف
            </label>
            <input
              id="new-name"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={80}
              placeholder="مثال: شاورما دجاج جبنة"
              className="field"
            />
          </div>
          <div>
            <label htmlFor="new-price" className="label mb-1.5 block">
              السعر ({CURRENCY})
            </label>
            <input
              id="new-price"
              type="number"
              min={0}
              step="0.5"
              inputMode="decimal"
              value={newPrice}
              onChange={(event) => setNewPrice(event.target.value)}
              placeholder="0.00"
              className="field font-bold tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="new-description" className="label mb-1.5 block">
              الوصف
            </label>
            <textarea
              id="new-description"
              rows={2}
              maxLength={300}
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              placeholder="وصف قصير يظهر في القائمة…"
              className="field resize-none"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink/10 bg-white/70 px-3 py-2.5 text-xs font-semibold">
            <input
              type="checkbox"
              checked={newAvailable}
              onChange={(event) => setNewAvailable(event.target.checked)}
              className="h-4 w-4 accent-[#E9A93A]"
            />
            متوفر للطلب الآن
          </label>
          {createError ? (
            <p className="rounded-lg bg-sumac/10 px-3 py-2 text-[11px] font-semibold text-sumac">
              {createError}
            </p>
          ) : null}
          <p className="text-[10px] text-ink/35">
            الأصناف الجديدة تُنشأ بدون مجموعات خيارات — يمكن إضافتها لاحقاً من قاعدة البيانات.
          </p>
        </div>
      </Sheet>

      {/* إضافة قسم */}
      <Sheet
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
        title="إضافة قسم جديد"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setCategoryOpen(false)} className="btn-ghost flex-1">
              إلغاء
            </button>
            <button
              type="button"
              onClick={createCategory}
              disabled={creatingCategory}
              className="btn-saffron flex-1"
            >
              {creatingCategory ? "جارٍ الإضافة…" : "إضافة القسم"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 px-5 py-5">
          <div>
            <label htmlFor="category-name" className="label mb-1.5 block">
              اسم القسم
            </label>
            <input
              id="category-name"
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              maxLength={60}
              placeholder="مثال: عروض الغداء"
              className="field"
            />
          </div>
          <div>
            <label htmlFor="category-description" className="label mb-1.5 block">
              وصف القسم
            </label>
            <input
              id="category-description"
              value={categoryDescription}
              onChange={(event) => setCategoryDescription(event.target.value)}
              maxLength={300}
              className="field"
            />
          </div>
          {categoryError ? (
            <p className="rounded-lg bg-sumac/10 px-3 py-2 text-[11px] font-semibold text-sumac">
              {categoryError}
            </p>
          ) : null}
        </div>
      </Sheet>

      {toast ? (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 animate-pop rounded-2xl bg-ink px-4 py-2.5 text-xs font-semibold text-toum shadow-2xl">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
