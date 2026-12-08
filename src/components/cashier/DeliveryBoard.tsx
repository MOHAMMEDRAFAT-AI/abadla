"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  Banknote,
  ChefHat,
  Clock3,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  ReceiptText,
  Search,
  Truck,
  UserRound,
  Wifi,
  WifiOff
} from "lucide-react";
import type { CashierOrderSummary } from "@/modules/billing/types";
import { DELIVERY_STATUS, DELIVERY_STATUS_LABEL } from "@/lib/constants";
import { formatDate, moneyWithCurrency, num, timeAgo } from "@/lib/money";
import { Sheet } from "@/components/ui";

type DeliveryFilter = "active" | "PENDING" | "IN_PROGRESS" | "DELIVERED";

export function DeliveryBoard({ initialOrders }: { initialOrders: CashierOrderSummary[] }) {
  const [orders, setOrders] = useState(initialOrders);
  const [filter, setFilter] = useState<DeliveryFilter>("active");
  const [search, setSearch] = useState("");
  const [connected, setConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dispatchOrder, setDispatchOrder] = useState<CashierOrderSummary | null>(null);
  const [driverName, setDriverName] = useState("");
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "error" } | null>(null);

  const knownPending = useRef(
    new Set(
      initialOrders
        .filter((o) => (o.deliveryStatus ?? DELIVERY_STATUS.PENDING) === DELIVERY_STATUS.PENDING)
        .map((o) => o.id)
    )
  );
  const mounted = useRef(false);
  const audio = useRef<AudioContext | null>(null);

  const notify = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const beep = useCallback(() => {
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const context = audio.current ?? new AudioCtor();
      audio.current = context;
      const play = (freq: number, start: number) => {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, context.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + 0.22);
        osc.connect(gain);
        gain.connect(context.destination);
        osc.start(context.currentTime + start);
        osc.stop(context.currentTime + start + 0.24);
      };
      play(780, 0);
      play(1040, 0.16);
    } catch {
      /* الصوت غير متاح */
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/cashier/delivery", { cache: "no-store" });
      if (!res.ok) return;
      const payload = (await res.json()) as { ok: boolean; data?: CashierOrderSummary[] };
      if (!payload.ok || !payload.data) return;

      const list = payload.data;
      const pendingNow = new Set(
        list
          .filter((o) => (o.deliveryStatus ?? DELIVERY_STATUS.PENDING) === DELIVERY_STATUS.PENDING)
          .map((o) => o.id)
      );
      const newOnes = [...pendingNow].filter((id) => !knownPending.current.has(id));
      knownPending.current = pendingNow;
      setOrders(list);

      if (mounted.current && newOnes.length > 0) {
        beep();
        notify(
          newOnes.length === 1
            ? "وصل طلب توصيل مدفوع جديد"
            : `وصل ${num(newOnes.length)} طلبات توصيل جديدة`
        );
      }
    } catch {
      /* إعادة المحاولة */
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
      });
      source.onerror = () => setConnected(false);
    } catch {
      setConnected(false);
    }
    const interval = setInterval(() => void loadOrders(), 15000);
    return () => {
      source?.close();
      clearInterval(interval);
    };
  }, [loadOrders]);

  async function manualRefresh() {
    setRefreshing(true);
    await loadOrders();
    setTimeout(() => setRefreshing(false), 500);
  }

  async function acceptOrder(orderId: string) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/cashier/delivery/${orderId}/accept`, { method: "POST" });
      const payload = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر قبول الطلب");
      await loadOrders();
      notify("تم قبول طلب التوصيل وبدأ التجهيز");
    } catch (e) {
      notify(e instanceof Error ? e.message : "تعذّر قبول الطلب", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function submitDispatch() {
    if (!dispatchOrder) return;
    if (driverName.trim().length < 2) {
      notify("أدخل اسم عامل الدليفري", "error");
      return;
    }
    setBusyId(dispatchOrder.id);
    try {
      const res = await fetch(`/api/cashier/delivery/${dispatchOrder.id}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ driverName: driverName.trim() })
      });
      const payload = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !payload.ok) throw new Error(payload.error ?? "تعذّر تسليم الطلب للدليفري");
      setDispatchOrder(null);
      setDriverName("");
      await loadOrders();
      notify("تم تسليم الطلب لعامل الدليفري");
    } catch (e) {
      notify(e instanceof Error ? e.message : "تعذّر تسليم الطلب للدليفري", "error");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = orders
    .filter((o) => {
      const st = o.deliveryStatus ?? DELIVERY_STATUS.PENDING;
      if (filter === "active") return st !== DELIVERY_STATUS.DELIVERED;
      return st === filter;
    })
    .filter((o) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        String(o.orderNumber).includes(q) ||
        (o.deliveryName ?? "").toLowerCase().includes(q) ||
        (o.deliveryPhone ?? "").toLowerCase().includes(q) ||
        (o.deliveryAddress ?? "").toLowerCase().includes(q) ||
        (o.driverName ?? "").toLowerCase().includes(q)
      );
    });

  const counts = {
    pending: orders.filter((o) => (o.deliveryStatus ?? "PENDING") === "PENDING").length,
    inProgress: orders.filter((o) => o.deliveryStatus === "IN_PROGRESS").length,
    delivered: orders.filter((o) => o.deliveryStatus === "DELIVERED").length
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-sumac">لوحة التوصيل</p>
          <h1 className="mt-0.5 text-3xl sm:text-4xl">طلبات الدليفري المدفوعة</h1>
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

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-ink/5 p-1">
          {(
            [
              ["active", `النشطة (${num(counts.pending + counts.inProgress + counts.delivered)})`],
              ["PENDING", `جديد (${num(counts.pending)})`],
              ["IN_PROGRESS", `قيد التجهيز (${num(counts.inProgress)})`],
              ["DELIVERED", `تم التسليم (${num(counts.delivered)})`]
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={clsx(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                filter === key ? "bg-white text-ink shadow-sm" : "text-ink/50 hover:text-ink"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/35" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم، الجوال، العنوان، أو رقم الطلب…"
            className="field py-2 pr-9 text-xs"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface mt-6 flex flex-col items-center gap-3 bg-white/75 py-16 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ink/5 text-ink/30">
            <Truck className="h-7 w-7" />
          </span>
          <p className="text-sm font-bold text-ink/60">لا توجد طلبات توصيل في هذا التصنيف</p>
          <p className="text-xs text-ink/40">ستظهر الطلبات المدفوعة عبر جوّال باي هنا تلقائياً.</p>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((order) => {
            const st = order.deliveryStatus ?? DELIVERY_STATUS.PENDING;
            const busy = busyId === order.id;
            return (
              <div
                key={order.id}
                className="surface flex flex-col justify-between bg-white/85 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-2xl tabular-nums">
                          #{num(order.orderNumber)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-parsley/12 px-2 py-0.5 text-[10px] font-bold text-parsley">
                          <Banknote className="h-3 w-3" /> مدفوع ·{" "}
                          {order.paymentProvider === "JAWWAL_PAY"
                            ? "جوّال باي"
                            : order.paymentProvider === "CARD"
                              ? "بطاقة"
                              : order.paymentProvider === "CASH"
                                ? "نقداً"
                                : "إلكتروني"}
                        </span>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink/40">
                        <Clock3 className="h-3 w-3" /> {timeAgo(order.createdAt)} ·{" "}
                        {num(order.itemsCount)} بنود
                      </p>
                    </div>
                    <span
                      className={clsx(
                        "rounded-full px-2.5 py-1 text-[10px] font-bold",
                        st === "PENDING"
                          ? "bg-saffron/20 text-[#8a5a05]"
                          : st === "IN_PROGRESS"
                            ? "bg-parsley/15 text-parsley"
                            : st === "DELIVERED"
                              ? "bg-ink/10 text-ink/65"
                              : "bg-ink/10 text-ink/65"
                      )}
                    >
                      {DELIVERY_STATUS_LABEL[st] ?? st}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 rounded-xl bg-toum/60 p-3 text-xs text-ink/75">
                    <div className="flex items-center gap-2">
                      <UserRound className="h-3.5 w-3.5 shrink-0 text-ink/40" />
                      <span className="font-bold">{order.deliveryName ?? "—"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-ink/40" />
                      {order.deliveryPhone ? (
                        <a
                          href={`tel:${order.deliveryPhone}`}
                          dir="ltr"
                          className="font-semibold text-sumac hover:underline"
                        >
                          {order.deliveryPhone}
                        </a>
                      ) : (
                        <span>—</span>
                      )}
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink/40" />
                      <span>{order.deliveryAddress ?? "—"}</span>
                    </div>
                    {order.items.length > 0 ? (
                      <div className="mt-2 border-t border-ink/10 pt-2">
                        <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-ink/50">
                          <ReceiptText className="h-3 w-3 shrink-0" /> الأصناف
                        </div>
                        <ul className="space-y-1 text-xs text-ink/75">
                          {order.items.map((item) => (
                            <li key={item.id} className="flex justify-between items-baseline">
                              <span className="font-semibold">{item.name}</span>
                              <span className="text-ink/50">×{item.quantity}</span>
                              {item.options.length > 0 && (
                                <span className="ml-1 text-[10px] text-ink/40">
                                  ({item.options.map((o) => o.name).join("، ")})
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {order.driverName ? (
                      <div className="flex items-center gap-2 border-t border-ink/10 pt-2 text-parsley">
                        <Truck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          السائق: <strong>{order.driverName}</strong>
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3">
                  <span className="font-display text-xl tabular-nums">
                    {moneyWithCurrency(order.totalMinor)}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        window.open(`/cashier/orders/${order.id}/receipt`, "_blank", "noopener")
                      }
                      className="btn-ghost btn-sm"
                    >
                      <Printer className="h-3.5 w-3.5" /> طباعة
                    </button>

                    {st === "PENDING" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => acceptOrder(order.id)}
                        className="btn-saffron btn-sm"
                      >
                        <ChefHat className="h-3.5 w-3.5" /> قبول الطلب
                      </button>
                    ) : null}

                    {st === "IN_PROGRESS" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setDispatchOrder(order);
                          setDriverName(order.driverName ?? "");
                        }}
                        className="btn-saffron btn-sm"
                      >
                        <Truck className="h-3.5 w-3.5" /> تسليم لعامل الدليفري
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Sheet
        open={!!dispatchOrder}
        onClose={() => setDispatchOrder(null)}
        title="تسليم الطلب لعامل الدليفري"
        subtitle={
          dispatchOrder
            ? `طلب #${num(dispatchOrder.orderNumber)} · ${dispatchOrder.deliveryName ?? ""}`
            : ""
        }
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDispatchOrder(null)}
              className="btn-ghost flex-1"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={submitDispatch}
              disabled={busyId !== null}
              className="btn-saffron flex-1"
            >
              تأكيد الخروج للتوصيل
            </button>
          </div>
        }
      >
        <div className="space-y-3 px-5 py-5">
          <label htmlFor="driver-name" className="block text-xs font-bold">
            اسم عامل الدليفري
          </label>
          <input
            id="driver-name"
            autoFocus
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submitDispatch();
            }}
            placeholder="مثال: أحمد"
            className="field text-sm"
          />
        </div>
      </Sheet>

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
