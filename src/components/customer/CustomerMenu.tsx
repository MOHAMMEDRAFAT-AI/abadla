"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowDown, Clock, Flame, KeyRound, Plus, ShoppingBag, Sparkles, Utensils } from "lucide-react";
import { validateTablePin } from "@/lib/table-pin";
import { Sheet } from "@/components/ui";
import type { CartLine, CategoryView, MenuItemView, TableView } from "@/modules/catalog/types";
import { CURRENCY, money, moneyWithCurrency, num } from "@/lib/money";
import { DEFAULT_ITEM_IMAGE } from "@/lib/constants";
import { Brand } from "@/components/ui";
import { ItemSheet } from "@/components/customer/ItemSheet";
import { CartSheet, OrderSuccess } from "@/components/customer/CartSheet";

const STORAGE_KEY = "alabdaleh.cart.v1";

function makeKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type AddToOrderTarget = { token: string; orderNumber: number; tableId: string } | null;

export function CustomerMenu({
  categories,
  tables,
  branch,
  addToOrder = null
}: {
  categories: CategoryView[];
  tables: TableView[];
  branch: { name: string; address: string | null; phone: string | null };
  addToOrder?: AddToOrderTarget;
}) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [channel, setChannel] = useState<"DINE_IN" | "DELIVERY">("DINE_IN");
  const [tableId, setTableId] = useState(addToOrder?.tableId ?? "");
  const [tablePin, setTablePin] = useState("");
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumeTableNumber, setResumeTableNumber] = useState("");
  const [resumePin, setResumePin] = useState("");
  const [resuming, setResuming] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [deliveryName, setDeliveryName] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [note, setNote] = useState("");
  const [activeCategory, setActiveCategory] = useState(categories[0]?.id ?? "");
  const [configItem, setConfigItem] = useState<MenuItemView | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ token: string; number: number; deliveryPin?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const idempotencyKey = useRef(makeKey());
  const submittingRef = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { cart?: CartLine[]; tableId?: string; note?: string };
        if (Array.isArray(saved.cart)) setCart(saved.cart);
        if (!addToOrder && saved.tableId && tables.some((table) => table.id === saved.tableId && !table.isOccupied)) {
          setTableId(saved.tableId);
        }
        if (typeof saved.note === "string") setNote(saved.note);
      }
    } catch {
      /* تجاهل بيانات محلية تالفة */
    }
    setHydrated(true);
  }, [tables, addToOrder]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cart, tableId, note }));
    } catch {
      /* التخزين ممتلئ أو محظور */
    }
  }, [cart, tableId, note, hydrated]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const sections = categories
      .map((category) => document.getElementById(`category-${category.id}`))
      .filter(Boolean) as HTMLElement[];
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) {
          setActiveCategory(visible.target.id.replace("category-", ""));
        }
      },
      { rootMargin: "-120px 0px -55% 0px", threshold: [0.05, 0.3, 0.6] }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [categories]);

  const totalMinor = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0),
    [cart]
  );
  const count = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);

  const addLine = useCallback((line: CartLine) => {
    setCart((current) => {
      const existing = current.find((item) => item.key === line.key);
      if (existing) {
        return current.map((item) =>
          item.key === line.key
            ? { ...item, quantity: Math.min(50, item.quantity + line.quantity) }
            : item
        );
      }
      return [...current, line];
    });
    setToast(`أُضيف ${line.name} إلى السلة`);
  }, []);

  function quickAdd(item: MenuItemView) {
    if (!item.isAvailable) return;
    if (item.optionGroups.length > 0) {
      setConfigItem(item);
      return;
    }
    addLine({
      key: `${item.id}||`,
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      unitPriceMinor: item.basePriceMinor,
      quantity: 1,
      note: "",
      options: []
    });
  }

  function changeQuantity(key: string, quantity: number) {
    setCart((current) =>
      current.map((line) => (line.key === key ? { ...line, quantity } : line))
    );
  }

  function removeLine(key: string) {
    setCart((current) => current.filter((line) => line.key !== key));
  }

  async function handleResumeOrder() {
    if (resuming) return;
    const numVal = Number(resumeTableNumber.trim());
    if (!Number.isInteger(numVal) || numVal < 1) {
      setResumeError("أدخل رقم طاولة صحيحاً");
      return;
    }
    if (!/^\d{4}$/.test(resumePin.trim())) {
      setResumeError("أدخل رمز الطاولة المكون من 4 أرقام");
      return;
    }
    setResuming(true);
    setResumeError(null);
    try {
      const response = await fetch("/api/orders/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableNumber: numVal, pin: resumePin.trim() })
      });
      const payload = (await response.json()) as {
        ok: boolean;
        data?: { publicToken: string };
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error ?? "تعذّر العثور على الطلب");
      }
      window.location.href = `/order/${encodeURIComponent(payload.data.publicToken)}`;
    } catch (e) {
      setResumeError(e instanceof Error ? e.message : "تعذّر العثور على الطلب");
    } finally {
      setResuming(false);
    }
  }

  function scrollToCategory(id: string) {
    setActiveCategory(id);
    document.getElementById(`category-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitOrder() {
    if (submittingRef.current) return;
    const effectiveChannel = addToOrder ? "DINE_IN" : channel;
    if (effectiveChannel === "DINE_IN" && !addToOrder) {
      if (!tableId) {
        setError("اختر رقم الطاولة أولاً");
        return;
      }
      const selected = tables.find((t) => t.id === tableId);
      if (selected?.isOccupied) {
        setError("هذه الطاولة مشغولة حالياً بطلب قائم");
        return;
      }
      const pinCheck = validateTablePin(tablePin);
      if (!pinCheck.ok) {
        setError(pinCheck.error);
        return;
      }
    }
    if (
      effectiveChannel === "DELIVERY" &&
      (deliveryName.trim().length < 2 ||
        deliveryPhone.trim().length < 6 ||
        deliveryAddress.trim().length < 5)
    ) {
      setError("أكمل بيانات التوصيل أولاً");
      return;
    }
    if (!cart.length) {
      setError("السلة فارغة");
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const itemsPayload = cart.map((line) => ({
        menuItemId: line.menuItemId,
        quantity: line.quantity,
        optionIds: line.options.map((option) => option.id),
        note: line.note || undefined
      }));

      if (addToOrder) {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(addToOrder.token)}/add`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: itemsPayload })
          }
        );
        const payload = (await response.json()) as { ok: boolean; error?: string };
        if (!response.ok || !payload.ok) {
          throw new Error(payload.error ?? "تعذّر إضافة الأصناف إلى الطلب");
        }
        setCartOpen(false);
        setCart([]);
        setNote("");
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          /* noop */
        }
        window.location.href = `/order/${encodeURIComponent(addToOrder.token)}`;
        return;
      }

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: effectiveChannel,
          tableId: effectiveChannel === "DINE_IN" ? tableId : undefined,
          tablePin: effectiveChannel === "DINE_IN" ? tablePin : undefined,
          deliveryName: effectiveChannel === "DELIVERY" ? deliveryName : undefined,
          deliveryPhone: effectiveChannel === "DELIVERY" ? deliveryPhone : undefined,
          deliveryAddress: effectiveChannel === "DELIVERY" ? deliveryAddress : undefined,
          note,
          idempotencyKey: idempotencyKey.current,
          items: itemsPayload
        })
      });
      const payload = (await response.json()) as {
        ok: boolean;
        data?: { publicToken: string; orderNumber: number; checkoutUrl?: string | null; deliveryPin?: string | null };
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error ?? "تعذّر إرسال الطلب");
      }
      if (payload.data.checkoutUrl) {
        setCartOpen(false);
        setCart([]);
        setNote("");
        idempotencyKey.current = makeKey();
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          /* noop */
        }
        window.location.href = payload.data.checkoutUrl;
        return;
      }
      setSuccess({ token: payload.data.publicToken, number: payload.data.orderNumber, deliveryPin: payload.data.deliveryPin ?? undefined });
      setCartOpen(false);
      setCart([]);
      setTablePin("");
      setNote("");
      idempotencyKey.current = makeKey();
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* noop */
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "تعذّر إرسال الطلب");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh pb-28">
      {addToOrder ? (
        <div className="sticky top-0 z-50 border-b border-saffron/30 bg-ink px-4 py-2.5 text-toum">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 text-xs">
            <span>
              تضيف أصنافاً إلى الطلب{" "}
              <strong className="text-saffron">#{num(addToOrder.orderNumber)}</strong>
            </span>
            <a
              href={`/order/${encodeURIComponent(addToOrder.token)}`}
              className="rounded-lg border border-toum/20 px-2.5 py-1 text-[11px] font-semibold text-toum/80 transition hover:bg-toum/10"
            >
              العودة للطلب
            </a>
          </div>
        </div>
      ) : null}
      <header className="relative overflow-hidden bg-ink text-toum">
        <div className="grill-lines absolute inset-0 opacity-50" aria-hidden />
        <div className="absolute -left-24 top-16 h-72 w-72 rounded-full bg-saffron/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 pb-9 pt-5 sm:px-8">
          <div className="flex items-center justify-between gap-2">
            <Brand />
            <div className="flex items-center gap-3">
              {!addToOrder ? (
                <button
                  type="button"
                  onClick={() => {
                    setResumeError(null);
                    setResumeOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-saffron/40 bg-saffron/15 px-3 py-1.5 text-[11px] font-bold text-saffron transition hover:bg-saffron/25"
                >
                  <KeyRound className="h-3.5 w-3.5" /> متابعة طلبي
                </button>
              ) : null}
              <a
                href="/login"
                className="hidden items-center gap-1.5 text-[11px] font-medium text-toum/45 transition hover:text-saffron sm:inline-flex"
              >
                <Utensils className="h-3.5 w-3.5" /> دخول الكاشير
              </a>
            </div>
          </div>

          <div className="mt-9 grid items-center gap-8 md:mt-12 md:grid-cols-[1.1fr_.9fr]">
            <div className="animate-rise">
              <span className="inline-flex items-center gap-2 rounded-full border border-saffron/30 bg-saffron/10 px-3 py-1 text-[11px] font-semibold text-saffron">
                <span className="h-1.5 w-1.5 rounded-full bg-saffron live-dot" />
                مفتوح الآن · يومياً ١١ ص — ١٢ م
              </span>
              <h1 className="mt-4 text-[2.7rem] leading-[1.08] sm:text-6xl">
                شاورما تُلفّ أمامك،
                <br />
                <span className="text-saffron">وتصل لطاولتك.</span>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-toum/55">
                اختر ما تشتهيه، حدّد طاولتك، وأرسل الطلب. الكاشير يراجعه ويؤكده، وأنت تتابع
                الحالة لحظة بلحظة — دون انتظار النادل.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a href="#menu" className="btn-saffron">
                  تصفح القائمة <ArrowDown className="h-4 w-4" />
                </a>
                <span className="inline-flex items-center gap-2 rounded-2xl border border-toum/12 px-4 py-3 text-xs text-toum/55">
                  <Clock className="h-4 w-4 text-saffron" /> جاهز خلال ١٠–١٥ دقيقة
                </span>
              </div>
            </div>

            <div className="relative hidden md:block">
              <div className="absolute inset-6 rounded-full bg-saffron/15 blur-2xl" aria-hidden />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/shawarma.svg"
                alt="شاورما العبادلة"
                className="relative w-full rounded-[2rem] border border-toum/10 shadow-2xl"
              />
              <span className="absolute -bottom-3 right-6 rotate-[-4deg] rounded-xl bg-sumac px-3 py-1.5 text-[11px] font-bold text-toum shadow-lg">
                فحم حقيقي · ثومية يومية
              </span>
            </div>
          </div>
        </div>

        <div className="relative flex items-center gap-6 overflow-hidden border-t border-toum/10 bg-smoke/60 px-5 py-2.5 text-[10px] tracking-wide text-toum/40">
          <span className="inline-flex items-center gap-1.5 text-saffron/80">
            <Flame className="h-3 w-3" /> على الفحم
          </span>
          <span>خبز يخرج ساخناً</span>
          <span>ثومية تُحضّر يومياً</span>
          <span className="hidden sm:inline">لحم ودجاج طازج</span>
          <span className="hidden sm:inline">بدون مواد حافظة</span>
        </div>
      </header>

      <nav className="sticky top-0 z-30 border-b border-ink/10 bg-toum/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-8">
          <div className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto">
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCategory(category.id)}
                className={clsx(
                  "shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition",
                  activeCategory === category.id
                    ? "bg-ink text-toum shadow-md"
                    : "border border-ink/10 bg-white/60 text-ink/60 hover:border-ink/25 hover:text-ink"
                )}
              >
                {category.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-saffron text-ink shadow-md transition hover:bg-saffron-soft"
            aria-label="السلة"
          >
            <ShoppingBag className="h-4.5 w-4.5" />
            {count > 0 ? (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-sumac px-1 text-[10px] font-bold text-toum">
                {num(count)}
              </span>
            ) : null}
          </button>
        </div>
      </nav>

      <main id="menu" className="mx-auto max-w-6xl px-4 pb-16 pt-7 sm:px-8">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold text-sumac">قائمة العبادلة</p>
            <h2 className="mt-1 text-3xl sm:text-4xl">اختر على راحتك</h2>
          </div>
          <p className="hidden text-xs text-ink/40 sm:block">
            الأسعار تشمل ضريبة القيمة المضافة
          </p>
        </div>

        <div className="space-y-10">
          {categories.map((category) => (
            <section
              key={category.id}
              id={`category-${category.id}`}
              className="scroll-mt-28"
              aria-labelledby={`title-${category.id}`}
            >
              <div className="mb-4 flex items-end justify-between gap-4 border-b border-ink/10 pb-3">
                <div>
                  <h3 id={`title-${category.id}`} className="text-2xl sm:text-3xl">
                    {category.name}
                  </h3>
                  {category.description ? (
                    <p className="mt-1 text-xs text-ink/45">{category.description}</p>
                  ) : null}
                </div>
                <span className="chip shrink-0">{num(category.items.length)} أصناف</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {category.items.map((item) => (
                  <article
                    key={item.id}
                    className={clsx(
                      "group relative flex gap-3 rounded-[1.4rem] border border-ink/8 bg-white/75 p-3 shadow-[0_18px_50px_-40px_rgba(23,19,16,.5)] transition",
                      item.isAvailable ? "hover:-translate-y-0.5 hover:border-saffron/40" : "opacity-70"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setConfigItem(item)}
                      className="relative h-28 w-24 shrink-0 overflow-hidden rounded-2xl bg-smoke sm:h-32 sm:w-28"
                      aria-label={`تفاصيل ${item.name}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl ?? DEFAULT_ITEM_IMAGE}
                        alt={item.name}
                        loading="lazy"
                        className={clsx(
                          "h-full w-full object-cover transition duration-500",
                          item.isAvailable ? "group-hover:scale-105" : "grayscale"
                        )}
                      />
                      {!item.isAvailable ? (
                        <span className="absolute inset-x-0 bottom-0 bg-ink/85 py-1 text-center text-[10px] font-bold text-toum">
                          غير متاح
                        </span>
                      ) : null}
                    </button>

                    <div className="flex min-w-0 flex-1 flex-col py-0.5">
                      <button
                        type="button"
                        onClick={() => setConfigItem(item)}
                        className="text-right"
                      >
                        <h4 className="truncate text-base font-bold text-ink">{item.name}</h4>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink/45">
                          {item.description ?? "من أطباق العبادلة المميزة."}
                        </p>
                      </button>

                      <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                        <div>
                          <p className="font-display text-lg leading-none text-ink tabular-nums">
                            {money(item.basePriceMinor)}
                            <span className="mr-1 text-[10px] font-sans text-ink/40">{CURRENCY}</span>
                          </p>
                          {item.optionGroups.length > 0 ? (
                            <p className="mt-1 text-[10px] text-ink/35">قابل للتخصيص</p>
                          ) : (
                            <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-parsley">
                              <Sparkles className="h-2.5 w-2.5" /> جاهز
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!item.isAvailable}
                          onClick={() => quickAdd(item)}
                          className="inline-flex items-center gap-1 rounded-xl bg-saffron px-3 py-2 text-xs font-bold text-ink shadow-sm transition hover:bg-saffron-soft disabled:bg-ink/10 disabled:text-ink/35 disabled:shadow-none"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={3} />
                          أضف
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-16 border-t border-ink/10 pt-6 text-center text-[11px] text-ink/35">
          <p className="font-display text-base text-ink/70">{branch.name}</p>
          {branch.address ? <p className="mt-1">{branch.address}</p> : null}
          <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            {branch.phone ? (
              <a
                href={`tel:${branch.phone.replace(/\s+/g, "")}`}
                className="font-semibold text-ink/55 transition hover:text-sumac"
              >
                {branch.phone}
              </a>
            ) : null}
            <span aria-hidden>·</span>
            <span>يومياً ١١ ص — ١٢ م</span>
          </p>
          <p className="mt-1">صُنع بحب على الفحم — جميع الأسعار بالشيكل.</p>
        </footer>
      </main>

      {count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(0.9rem+env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-toum shadow-[0_20px_50px_-15px_rgba(23,19,16,.6)] transition hover:bg-coal"
          >
            <span className="flex items-center gap-2.5">
              <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-saffron text-ink">
                <ShoppingBag className="h-4 w-4" />
                <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-sumac px-1 text-[10px] font-bold text-toum">
                  {num(count)}
                </span>
              </span>
              <span className="text-right">
                <span className="block text-[10px] text-toum/50">سلة الطلب</span>
                <span className="block text-sm font-bold tabular-nums">
                  {moneyWithCurrency(totalMinor)}
                </span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-saffron">
              عرض السلة <ArrowDown className="h-3.5 w-3.5 rotate-180" />
            </span>
          </button>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 animate-pop rounded-full bg-ink px-4 py-2 text-xs font-semibold text-toum shadow-xl">
          {toast}
        </div>
      ) : null}

      <ItemSheet
        item={configItem}
        open={!!configItem}
        onClose={() => setConfigItem(null)}
        onAdd={addLine}
      />

      <CartSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        lines={cart}
        tables={tables}
        channel={addToOrder ? "DINE_IN" : channel}
        onChannelChange={setChannel}
        isAddingToExisting={Boolean(addToOrder)}
        tableId={tableId}
        onTableChange={setTableId}
        tablePin={tablePin}
        onTablePinChange={setTablePin}
        deliveryName={deliveryName}
        onDeliveryNameChange={setDeliveryName}
        deliveryPhone={deliveryPhone}
        onDeliveryPhoneChange={setDeliveryPhone}
        deliveryAddress={deliveryAddress}
        onDeliveryAddressChange={setDeliveryAddress}
        note={note}
        onNoteChange={setNote}
        onQuantity={changeQuantity}
        onRemove={removeLine}
        onSubmit={submitOrder}
        submitting={submitting}
        error={error}
        totalMinor={totalMinor}
      />

      <Sheet
        open={resumeOpen}
        onClose={() => setResumeOpen(false)}
        title="العودة إلى طلب الطاولة"
        subtitle="أدخل رقم الطاولة والرمز السري (4 أرقام) لمتابعة طلبك أو الإضافة إليه"
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setResumeOpen(false)}
              className="btn-ghost flex-1"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleResumeOrder}
              disabled={resuming}
              className="btn-saffron flex-1"
            >
              {resuming ? "جارٍ التحقق…" : "فتح طلبي"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 px-5 py-5">
          {tables.some((t) => t.isOccupied) ? (
            <div>
              <p className="mb-2 text-xs font-bold text-ink/70">الطاولات المشغولة حالياً</p>
              <div className="flex flex-wrap gap-2">
                {tables
                  .filter((t) => t.isOccupied)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setResumeTableNumber(String(t.number))}
                      className={
                        resumeTableNumber === String(t.number)
                          ? "rounded-xl bg-ink px-3 py-1.5 text-xs font-bold text-saffron"
                          : "rounded-xl border border-ink/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink/75 hover:border-ink/35"
                      }
                    >
                      طاولة {num(t.number)}
                    </button>
                  ))}
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="resume-table-num" className="mb-1.5 block text-xs font-bold">
              رقم الطاولة
            </label>
            <input
              id="resume-table-num"
              type="number"
              min={1}
              inputMode="numeric"
              dir="ltr"
              value={resumeTableNumber}
              onChange={(e) => setResumeTableNumber(e.target.value)}
              placeholder="مثال: 3"
              className="field text-center text-base font-bold tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="resume-pin" className="mb-1.5 block text-xs font-bold">
              رمز الطاولة السري (4 أرقام)
            </label>
            <input
              id="resume-pin"
              type="password"
              inputMode="numeric"
              dir="ltr"
              maxLength={4}
              value={resumePin}
              onChange={(e) => setResumePin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleResumeOrder();
              }}
              placeholder="••••"
              className="field text-center font-display text-2xl tracking-[0.4em] tabular-nums"
            />
          </div>

          {resumeError ? (
            <p className="rounded-xl bg-sumac/10 px-3 py-2 text-xs font-semibold text-sumac">
              {resumeError}
            </p>
          ) : null}
        </div>
      </Sheet>

      {success ? (
        <OrderSuccess
          orderNumber={success.number}
          token={success.token}
          deliveryPin={success.deliveryPin}
          onNewOrder={() => setSuccess(null)}
        />
      ) : null}
    </div>
  );
}
