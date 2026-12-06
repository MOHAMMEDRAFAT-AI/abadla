"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  Banknote,
  Bell,
  ChefHat,
  CheckCircle2,
  Clock3,
  LayoutList,
  RefreshCw,
  Search,
  Truck,
  Wifi,
  WifiOff
} from "lucide-react";
import type { CashierOrderDetail, CashierOrderSummary } from "@/modules/billing/types";
import type { CategoryView } from "@/modules/catalog/types";
import { formatDate, money, num, timeAgo } from "@/lib/money";
import { ORDER_STATUS_SHORT } from "@/lib/constants";
import { OrderEditor } from "@/components/cashier/OrderEditor";

type Filter = "active" | "pending" | "confirmed" | "delivered";
type Stats = {
  pending: number;
  confirmed: number;
  deliveredToday: number;
  paidToday: number;
  deliveryNew: number;
  deliveryInProgress: number;
  deliveryOut: number;
  deliveryCompletedToday: number;
};

export function CashierBoard({
  initialOrders,
  initialStats,
  menu
}: {
  initialOrders: CashierOrderSummary[];
  initialStats: Stats;
  menu: CategoryView[];
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [stats, setStats] = useState(initialStats);
  const [filter, setFilter] = useState<Filter>("active");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialOrders.find((order) => order.status === "PENDING_CONFIRMATION")?.id ??
      initialOrders[0]?.id ??
      null
  );
  const [detail, setDetail] = useState<CashierOrderDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "error" } | null>(null);
  const [detailTick, setDetailTick] = useState(0);

  const knownPending = useRef(
    new Set(initialOrders.filter((order) => order.status === "PENDING_CONFIRMATION").map((order) => order.id))
  );
  const knownAdditions = useRef(
    new Map(initialOrders.map((order) => [order.id, order.pendingAdditionCount] as const))
  );
  const mounted = useRef(false);
  const audio = useRef<AudioContext | null>(null);

  const notify = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const beep = useCallback(() => {
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const context = audio.current ?? new AudioCtor();
      audio.current = context;
      const play = (frequency: number, start: number) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, context.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + 0.22);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(context.currentTime + start);
        oscillator.stop(context.currentTime + start + 0.24);
      };
      play(880, 0);
      play(1180, 0.16);
    } catch {
      /* الصوت غير متاح دون تفاعل المستخدم */
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const [ordersResponse, statsResponse] = await Promise.all([
        fetch("/api/cashier/orders", { cache: "no-store" }),
        fetch("/api/cashier/stats", { cache: "no-store" })
      ]);
      if (ordersResponse.ok) {
        const payload = (await ordersResponse.json()) as {
          ok: boolean;
          data?: CashierOrderSummary[];
        };
        if (payload.ok && payload.data) {
          const list = payload.data;
          const pendingNow = new Set(
            list.filter((order) => order.status === "PENDING_CONFIRMATION").map((order) => order.id)
          );
          const newOnes = [...pendingNow].filter((id) => !knownPending.current.has(id));
          knownPending.current = pendingNow;

          const previousAdditions = knownAdditions.current;
          const additions = list.filter(
            (order) =>
              order.pendingAdditionCount > 0 &&
              (previousAdditions.get(order.id) ?? 0) < order.pendingAdditionCount
          );
          knownAdditions.current = new Map(
            list.map((order) => [order.id, order.pendingAdditionCount] as const)
          );

          setOrders(list);
          if (mounted.current && newOnes.length > 0) {
            beep();
            notify(
              newOnes.length === 1 ? "وصل طلب جديد" : `وصل ${num(newOnes.length)} طلبات جديدة`
            );
          } else if (mounted.current && additions.length > 0) {
            beep();
            const first = additions[0];
            notify(
              additions.length === 1
                ? `أضاف الزبون أصنافاً إلى الطلب #${num(first.orderNumber)}`
                : `إضافات جديدة على ${num(additions.length)} طلبات`
            );
          }
        }
      }
      if (statsResponse.ok) {
        const payload = (await statsResponse.json()) as {
          ok: boolean;
          data?: Stats;
        };
        if (payload.ok && payload.data) setStats(payload.data);
      }
    } catch {
      /* إعادة المحاولة في الدورة القادمة */
    }
  }, [beep, notify]);

  useEffect(() => {
    mounted.current = true;
    let source: EventSource | null = null;
    try {
      source = new EventSource("/api/realtime/stream?scope=cashier");
      source.addEventListener("ready", () => setConnected(true));
      source.addEventListener("update", () => {
        setConnected(true);
        void loadOrders();
        // نحدّث الطلب المفتوح أيضاً حتى تظهر إضافات الزبون فوراً
        setDetailTick((tick) => tick + 1);
      });
      source.onerror = () => setConnected(false);
    } catch {
      setConnected(false);
    }

    const interval = setInterval(() => {
      void loadOrders();
    }, 15000);

    return () => {
      source?.close();
      clearInterval(interval);
    };
  }, [loadOrders]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    setDetailError(null);
    fetch(`/api/cashier/orders/${selectedId}`, { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as {
          ok: boolean;
          data?: CashierOrderDetail;
          error?: string;
        };
        if (!payload.ok || !payload.data) throw new Error(payload.error ?? "تعذّر تحميل الطلب");
        if (!cancelled) setDetail(payload.data);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setDetail(null);
          setDetailError(error instanceof Error ? error.message : "تعذّر تحميل الطلب");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, detailTick]);

  const refreshAll = useCallback(async () => {
    await loadOrders();
    setDetailTick((tick) => tick + 1);
  }, [loadOrders]);

  async function manualRefresh() {
    setRefreshing(true);
    await refreshAll();
    setTimeout(() => setRefreshing(false), 500);
  }

  useEffect(() => {
    if (selectedId) return;
    if (orders.length === 0) return;
    setSelectedId(
      orders.find((order) => order.status === "PENDING_CONFIRMATION")?.id ?? orders[0].id
    );
  }, [orders, selectedId]);

  const filtered = orders
    .filter((order) => {
      if (filter === "pending") return order.status === "PENDING_CONFIRMATION";
      if (filter === "confirmed") return order.status === "CONFIRMED";
      if (filter === "delivered") return order.status === "DELIVERED";
      return true;
    })
    .filter((order) => {
      const term = search.trim();
      if (!term) return true;
      return (
        String(order.orderNumber).includes(term) ||
        String(order.tableNumber ?? "").includes(term) ||
        (order.deliveryName ?? "").includes(term) ||
        (order.deliveryPhone ?? "").includes(term) ||
        (order.note ?? "").includes(term)
      );
    });

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-sumac">لوحة الكاشير</p>
          <h1 className="mt-0.5 text-3xl sm:text-4xl">الطلبات المباشرة</h1>
          <p className="mt-1 text-[11px] text-ink/40">{formatDate(new Date())}</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold",
              connected
                ? "border-parsley/30 bg-parsley/10 text-parsley"
                : "border-saffron/40 bg-saffron/10 text-[#8a5a05]"
            )}
          >
            {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {connected ? "متصل · تحديث لحظي" : "وضع الاحتياط"}
          </span>
          <button
            type="button"
            onClick={manualRefresh}
            className="grid h-9 w-9 place-items-center rounded-xl border border-ink/12 bg-white/70 text-ink/50 transition hover:text-ink"
            aria-label="تحديث"
          >
            <RefreshCw className={clsx("h-4 w-4", refreshing && "animate-spin")} />
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <StatCard
          label="بانتظار التأكيد"
          value={stats.pending}
          icon={Clock3}
          tone="saffron"
          active={filter === "pending"}
          onClick={() => setFilter(filter === "pending" ? "active" : "pending")}
        />
        <StatCard
          label="طلبات مؤكدة"
          value={stats.confirmed}
          icon={CheckCircle2}
          tone="parsley"
          active={filter === "confirmed"}
          onClick={() => setFilter(filter === "confirmed" ? "active" : "confirmed")}
        />
        <StatCard
          label="سُلّمت اليوم"
          value={stats.deliveredToday}
          icon={Truck}
          tone="ink"
          active={filter === "delivered"}
          onClick={() => setFilter(filter === "delivered" ? "active" : "delivered")}
        />
        <StatCard
          label="مدفوع اليوم"
          value={stats.paidToday}
          icon={Banknote}
          tone="sumac"
          active={false}
          onClick={() => setFilter("active")}
        />
      </div>

      <a
        href="/cashier/delivery"
        className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink/10 bg-white/70 px-4 py-2.5 text-xs transition hover:border-saffron/50 hover:bg-white"
      >
        <span className="inline-flex items-center gap-2 font-bold text-ink">
          <Truck className="h-4 w-4 text-sumac" />
          طلبات التوصيل (الدليفري)
        </span>
        <span className="flex flex-wrap items-center gap-3 text-[11px] text-ink/60">
          <span>جديد: <strong className="text-ink">{num(stats.deliveryNew)}</strong></span>
          <span>قيد التجهيز: <strong className="text-ink">{num(stats.deliveryInProgress)}</strong></span>
          <span>مع الدليفري: <strong className="text-ink">{num(stats.deliveryOut)}</strong></span>
          <span>مكتمل اليوم: <strong className="text-parsley">{num(stats.deliveryCompletedToday)}</strong></span>
          <span className="font-bold text-sumac">فتح لوحة التوصيل ←</span>
        </span>
      </a>

      <div className="mt-4 grid gap-4 lg:grid-cols-[330px_1fr] xl:grid-cols-[360px_1fr]">
        <aside className="surface flex flex-col overflow-hidden bg-white/70 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)]">
          <div className="border-b border-ink/10 px-3 py-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold">
                <LayoutList className="h-4 w-4 text-sumac" /> قائمة الطلبات
              </h2>
              <span className="text-[10px] text-ink/35">{num(orders.length)} نشط</span>
            </div>
            <div className="flex gap-1 rounded-xl bg-ink/5 p-1">
              {(
                [
                  ["active", "الكل"],
                  ["pending", "جديد"],
                  ["confirmed", "مؤكد"],
                  ["delivered", "مُسلَّم"]
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={clsx(
                    "flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition",
                    filter === key ? "bg-white text-ink shadow-sm" : "text-ink/45 hover:text-ink"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative mt-2">
              <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/30" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="رقم الطلب أو الطاولة…"
                className="field py-2 pr-8 text-[11px]"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
            {filtered.map((order) => {
              const active = order.id === selectedId;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => {
                    setDetail(null);
                    setSelectedId(order.id);
                  }}
                  className={clsx(
                    "ticket-notch relative w-full rounded-xl border p-3 text-right transition",
                    active
                      ? "border-ink/20 bg-ink text-toum shadow-lg"
                      : "border-ink/10 bg-white/80 hover:border-saffron/40 hover:bg-white"
                  )}
                >
                  <span
                    className={clsx(
                      "absolute inset-y-2 right-0 w-1 rounded-full",
                      order.status === "PENDING_CONFIRMATION"
                        ? "bg-saffron"
                        : order.status === "CONFIRMED"
                          ? "bg-parsley"
                          : order.status === "PAID"
                            ? "bg-sumac"
                            : "bg-ink/35"
                    )}
                  />
                  <div className="flex items-start justify-between gap-2 pr-2">
                    <div>
                      <p
                        className={clsx(
                          "font-display text-2xl leading-none tabular-nums",
                          active ? "text-saffron" : "text-ink"
                        )}
                      >
                        #{num(order.orderNumber)}
                      </p>
                      <p
                        className={clsx(
                          "mt-1 text-[10px]",
                          active ? "text-toum/45" : "text-ink/40"
                        )}
                      >
                        {order.channel === "DELIVERY"
                          ? `توصيل · ${order.deliveryName ?? "بدون اسم"}`
                          : order.tableNumber != null
                            ? `طاولة ${num(order.tableNumber)}`
                            : "بدون طاولة"} · {timeAgo(order.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={clsx(
                          "rounded-full px-2 py-0.5 text-[9px] font-bold",
                          order.status === "PENDING_CONFIRMATION"
                            ? "bg-saffron/20 text-[#8a5a05]"
                            : order.status === "CONFIRMED"
                              ? "bg-parsley/15 text-parsley"
                              : order.status === "PAID"
                                ? "bg-sumac/15 text-sumac"
                                : active
                                  ? "bg-toum/15 text-toum"
                                  : "bg-ink/10 text-ink/65"
                        )}
                      >
                        {ORDER_STATUS_SHORT[order.status] ?? order.status}
                      </span>
                      {order.pendingAdditionCount > 0 ? (
                        <span className="rounded-full bg-sumac px-2 py-0.5 text-[9px] font-bold text-toum">
                          +{num(order.pendingAdditionCount)} إضافة
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between pr-2">
                    <span
                      className={clsx(
                        "text-[10px]",
                        active ? "text-toum/45" : "text-ink/40"
                      )}
                    >
                      {num(order.itemsCount)} بنود
                      {order.note ? " · ملاحظة" : ""}
                    </span>
                    <span className="text-xs font-bold tabular-nums">
                      {money(order.totalMinor)}
                    </span>
                  </div>
                </button>
              );
            })}

            {filtered.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-ink/5">
                  <ChefHat className="h-5 w-5 text-ink/30" />
                </span>
                <p className="text-xs font-semibold text-ink/50">لا توجد طلبات في هذا التصنيف</p>
                <p className="text-[10px] text-ink/30">ستظهر الطلبات الجديدة هنا فوراً.</p>
              </div>
            ) : null}
          </div>

          <div className="border-t border-ink/10 px-3 py-2 text-center text-[9px] text-ink/30">
            <Bell className="mr-1 inline h-2.5 w-2.5" /> تنبيه صوتي عند وصول طلب جديد
          </div>
        </aside>

        <section className="min-w-0">
          {detailError ? (
            <div className="surface bg-white/80 px-6 py-12 text-center">
              <p className="text-sm font-semibold text-sumac">{detailError}</p>
              <button type="button" onClick={refreshAll} className="btn-ghost btn-sm mt-3">
                إعادة المحاولة
              </button>
            </div>
          ) : loadingDetail && !detail ? (
            <div className="surface animate-pulse bg-white/60 p-6">
              <div className="h-14 w-40 rounded-xl bg-ink/8" />
              <div className="mt-5 h-24 rounded-xl bg-ink/5" />
              <div className="mt-3 h-24 rounded-xl bg-ink/5" />
            </div>
          ) : detail ? (
            <OrderEditor
              key={detail.order.id}
              detail={detail}
              menu={menu}
              onRefresh={refreshAll}
              notify={notify}
            />
          ) : (
            <div className="surface flex flex-col items-center justify-center gap-3 bg-white/70 px-6 py-20 text-center">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-ink text-saffron">
                <ChefHat className="h-7 w-7" />
              </span>
              <h2 className="text-2xl">اختر طلباً للبدء</h2>
              <p className="max-w-xs text-xs leading-relaxed text-ink/45">
                الطلبات الجديدة تظهر في القائمة تلقائياً مع تنبيه صوتي. افتح الطلب لمراجعة
                الأصناف وتعديل الفاتورة قبل اعتمادها.
              </p>
            </div>
          )}
        </section>
      </div>

      {toast ? (
        <div
          className={clsx(
            "fixed bottom-6 left-1/2 z-50 -translate-x-1/2 animate-pop rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-2xl",
            toast.tone === "error" ? "bg-sumac text-toum" : "bg-ink text-toum"
          )}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  active,
  onClick
}: {
  label: string;
  value: number;
  icon: typeof Clock3;
  tone: "saffron" | "parsley" | "ink" | "sumac";
  active: boolean;
  onClick: () => void;
}) {
  const tones = {
    saffron: "bg-saffron/15 text-[#8a5a05]",
    parsley: "bg-parsley/12 text-parsley",
    ink: "bg-ink/8 text-ink/60",
    sumac: "bg-sumac/12 text-sumac"
  } as const;
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-right transition sm:px-4 sm:py-3",
        active
          ? "border-ink/25 bg-white shadow-md"
          : "border-ink/10 bg-white/55 hover:border-ink/20 hover:bg-white/80"
      )}
    >
      <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-xl", tones[tone])}>
        <Icon className="h-4 w-4" />
      </span>
      <span>
        <span className="block font-display text-xl leading-none tabular-nums sm:text-2xl">
          {num(value)}
        </span>
        <span className="mt-0.5 block text-[10px] text-ink/40">{label}</span>
      </span>
    </button>
  );
}
