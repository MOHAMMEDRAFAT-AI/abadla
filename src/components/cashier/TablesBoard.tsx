"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock3,
  Grid3X3,
  Plus,
  RefreshCw,
  Search,
  TimerReset,
  Truck,
  Utensils,
  Wifi,
  WifiOff,
  X
} from "lucide-react";
import type { CategoryView } from "@/modules/catalog/types";
import type { CashierOrderDetail } from "@/modules/billing/types";
import type {
  CashierTable,
  CashierTableIntervention,
  CashierTablesSummary
} from "@/modules/tables/types";
import type { TableInterventionKind, TableStatus } from "@/lib/tables";
import { TABLE_STATUS_HINT, TABLE_STATUS_LABEL } from "@/lib/tables";
import { formatDate, money, num, timeAgo } from "@/lib/money";
import { OrderEditor } from "@/components/cashier/OrderEditor";
import { PosPanel } from "@/components/cashier/PosPanel";

type Filter = "ALL" | TableStatus;

const TABLE_TONE: Record<
  TableStatus,
  { card: string; badge: string; dot: string; number: string }
> = {
  AVAILABLE: {
    card: "border-parsley/25 bg-white/80 hover:border-parsley/60 hover:shadow-lg",
    badge: "bg-parsley/12 text-parsley",
    dot: "bg-parsley",
    number: "text-ink"
  },
  OCCUPIED: {
    card: "border-saffron/40 bg-saffron/10 hover:border-saffron/70 hover:shadow-lg",
    badge: "bg-saffron/25 text-[#8a5a05]",
    dot: "bg-saffron",
    number: "text-[#6b4706]"
  },
  AWAITING_PAYMENT: {
    card: "border-sumac/30 bg-sumac/8 hover:border-sumac/60 hover:shadow-lg",
    badge: "bg-sumac/15 text-sumac",
    dot: "bg-sumac",
    number: "text-sumac"
  }
};

const INTERVENTION_META: Record<
  TableInterventionKind,
  { label: string; icon: typeof Clock3; chip: string; accent: string }
> = {
  ADDITIONS_PENDING: {
    label: "إضافات بانتظار التأكيد",
    icon: Plus,
    chip: "bg-sumac text-toum",
    accent: "border-sumac/50"
  },
  AWAITING_CONFIRMATION: {
    label: "دون تجهيز",
    icon: TimerReset,
    chip: "bg-saffron text-[#6b4706]",
    accent: "border-saffron/60"
  },
  AWAITING_DELIVERY: {
    label: "لم يُسلَّم بعد",
    icon: Utensils,
    chip: "bg-saffron/80 text-[#6b4706]",
    accent: "border-saffron/50"
  },
  AWAITING_PAYMENT: {
    label: "لم يُدفع بعد",
    icon: Banknote,
    chip: "bg-sumac/85 text-toum",
    accent: "border-sumac/40"
  }
};

export function TablesBoard({
  initialTables,
  initialSummary,
  initialInterventions,
  menu
}: {
  initialTables: CashierTable[];
  initialSummary: CashierTablesSummary;
  initialInterventions: CashierTableIntervention[];
  menu: CategoryView[];
}) {
  const [tables, setTables] = useState(initialTables);
  const [summary, setSummary] = useState(initialSummary);
  const [interventions, setInterventions] = useState(initialInterventions);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [connected, setConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pos, setPos] = useState<{ channel: "DINE_IN" | "DELIVERY"; tableId?: string; key: number } | null>(
    null
  );
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CashierOrderDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailTick, setDetailTick] = useState(0);
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "error" } | null>(null);

  const notify = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadTables = useCallback(async () => {
    try {
      const response = await fetch("/api/cashier/tables", { cache: "no-store" });
      if (!response.ok) return;
      const payload = (await response.json()) as {
        ok: boolean;
        data?: {
          tables: CashierTable[];
          summary: CashierTablesSummary;
          interventions?: CashierTableIntervention[];
        };
      };
      if (payload.ok && payload.data) {
        setTables(payload.data.tables);
        setSummary(payload.data.summary);
        setInterventions(payload.data.interventions ?? []);
      }
    } catch {
      /* إعادة المحاولة في الدورة القادمة */
    }
  }, []);

  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource("/api/realtime/stream?scope=cashier");
      source.addEventListener("ready", () => setConnected(true));
      source.addEventListener("update", () => {
        setConnected(true);
        void loadTables();
        setDetailTick((tick) => tick + 1);
      });
      source.onerror = () => setConnected(false);
    } catch {
      setConnected(false);
    }

    const interval = setInterval(() => {
      void loadTables();
    }, 15000);

    return () => {
      source?.close();
      clearInterval(interval);
    };
  }, [loadTables]);

  useEffect(() => {
    if (!activeOrderId) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [activeOrderId]);

  useEffect(() => {
    if (!activeOrderId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    setDetailError(null);
    fetch(`/api/cashier/orders/${activeOrderId}`, { cache: "no-store" })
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
  }, [activeOrderId, detailTick]);

  const refreshAll = useCallback(async () => {
    await loadTables();
    setDetailTick((tick) => tick + 1);
  }, [loadTables]);

  async function manualRefresh() {
    setRefreshing(true);
    await refreshAll();
    setTimeout(() => setRefreshing(false), 500);
  }

  function openNewOrder(channel: "DINE_IN" | "DELIVERY", tableId?: string) {
    setPos({ channel, tableId, key: Date.now() });
  }

  function openTable(table: CashierTable) {
    if (table.status === "AVAILABLE") {
      openNewOrder("DINE_IN", table.id);
      return;
    }
    if (table.activeOrder) {
      setDetail(null);
      setActiveOrderId(table.activeOrder.id);
      return;
    }
    void loadTables();
  }

  function openIntervention(item: CashierTableIntervention) {
    setDetail(null);
    setActiveOrderId(item.orderId);
  }

  function closeOrder() {
    setActiveOrderId(null);
    setDetail(null);
    setDetailError(null);
    void loadTables();
  }

  async function handleCreated(orderId: string) {
    setPos(null);
    await loadTables();
    setDetail(null);
    setActiveOrderId(orderId);
  }

  const filtered = useMemo(() => {
    const term = search.trim();
    return tables
      .filter((table) => (filter === "ALL" ? true : table.status === filter))
      .filter((table) => {
        if (!term) return true;
        return (
          String(table.number).includes(term) ||
          (table.label ?? "").includes(term) ||
          String(table.activeOrder?.orderNumber ?? "").includes(term)
        );
      });
  }, [tables, filter, search]);

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-sumac">إدارة الصالة ونقطة البيع</p>
          <h1 className="mt-0.5 text-3xl sm:text-4xl">الطاولات والكاشير</h1>
          <p className="mt-1 text-[11px] text-ink/40">
            {formatDate(new Date())} · حالة كل طاولة مشتقة من طلباتها المفتوحة مباشرة
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold",
              connected
                ? "border-parsley/30 bg-parsley/10 text-parsley"
                : "border-saffron/40 bg-saffron/10 text-[#8a5a05]"
            )}
          >
            {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {connected ? "متصل · تحديث لحظي" : "وضع الاحتياط · تحديث دوري"}
          </span>
          <button
            type="button"
            onClick={manualRefresh}
            aria-label="تحديث الطاولات"
            className="grid h-9 w-9 place-items-center rounded-xl border border-ink/12 bg-white/70 text-ink/50 transition hover:text-ink"
          >
            <RefreshCw className={clsx("h-4 w-4", refreshing && "animate-spin")} />
          </button>
          <button
            type="button"
            onClick={() => openNewOrder("DELIVERY")}
            className="btn-ghost btn-sm"
          >
            <Truck className="h-3.5 w-3.5" /> طلب توصيل
          </button>
          <button
            type="button"
            onClick={() => openNewOrder("DINE_IN")}
            className="btn-saffron btn-sm"
          >
            <Plus className="h-3.5 w-3.5" /> طلب جديد
          </button>
        </div>
      </div>

      {interventions.length > 0 ? (
        <section className="mt-4 overflow-hidden rounded-2xl border border-sumac/35 bg-sumac/[0.06] shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sumac/15 px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-2.5">
              <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-sumac text-toum">
                <AlertTriangle className="h-4 w-4" />
                <span className="absolute -left-1 -top-1 h-2.5 w-2.5 animate-ping rounded-full bg-sumac/60" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-ink">طاولات بحاجة للتدخل الآن</h2>
                <p className="text-[10px] text-ink/45">
                  {num(interventions.length)} طاولة · الوقت محسوب من آخر تفاعل على الطلب
                </p>
              </div>
            </div>
            <span className="rounded-full bg-sumac px-2.5 py-1 text-[10px] font-bold tabular-nums text-toum">
              {num(interventions.length)}
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto px-3 py-2.5 sm:px-4">
            {interventions.map((item) => {
              const meta = INTERVENTION_META[item.primaryKind];
              const Icon = meta.icon;
              return (
                <button
                  key={item.orderId}
                  type="button"
                  onClick={() => openIntervention(item)}
                  className={clsx(
                    "min-w-[196px] shrink-0 rounded-xl border bg-white/90 p-2.5 text-right transition hover:-translate-y-0.5 hover:shadow-md",
                    meta.accent
                  )}
                  title={`${meta.label} — ${timeAgo(item.lastActivityAt)}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xl leading-none text-ink">
                      طاولة {num(item.tableNumber)}
                    </span>
                    <span className="rounded-full bg-ink/5 px-1.5 py-0.5 text-[9px] font-bold text-ink/45">
                      #{num(item.orderNumber)}
                    </span>
                  </div>
                  <span
                    className={clsx(
                      "mt-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold",
                      meta.chip
                    )}
                  >
                    <Icon className="h-2.5 w-2.5" />
                    {meta.label}
                  </span>
                  <div className="mt-1.5 flex items-center justify-between text-[9px] text-ink/45">
                    <span className="inline-flex items-center gap-1 font-semibold text-sumac">
                      <Clock3 className="h-2.5 w-2.5" />
                      {timeAgo(item.lastActivityAt)}
                    </span>
                    <span className="tabular-nums">{money(item.totalMinor)}</span>
                  </div>
                  {item.kinds.length > 1 ? (
                    <span className="mt-1 block text-[8px] font-semibold text-ink/35">
                      +{num(item.kinds.length - 1)} تنبيه آخر على الطلب
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <SummaryCard
          label="إجمالي الطاولات"
          value={summary.total}
          icon={Grid3X3}
          tone="ink"
          active={filter === "ALL"}
          onClick={() => setFilter("ALL")}
        />
        <SummaryCard
          label="متاحة"
          value={summary.available}
          icon={CheckCircle2}
          tone="parsley"
          active={filter === "AVAILABLE"}
          onClick={() => setFilter(filter === "AVAILABLE" ? "ALL" : "AVAILABLE")}
        />
        <SummaryCard
          label="مشغولة"
          value={summary.occupied}
          icon={Clock3}
          tone="saffron"
          active={filter === "OCCUPIED"}
          onClick={() => setFilter(filter === "OCCUPIED" ? "ALL" : "OCCUPIED")}
        />
        <SummaryCard
          label="بانتظار الدفع"
          value={summary.awaitingPayment}
          icon={Banknote}
          tone="sumac"
          active={filter === "AWAITING_PAYMENT"}
          onClick={() => setFilter(filter === "AWAITING_PAYMENT" ? "ALL" : "AWAITING_PAYMENT")}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-ink/45">
          {(["AVAILABLE", "OCCUPIED", "AWAITING_PAYMENT"] as const).map((status) => (
            <span key={status} className="inline-flex items-center gap-1.5">
              <span className={clsx("h-2 w-2 rounded-full", TABLE_TONE[status].dot)} />
              {TABLE_STATUS_LABEL[status]}
            </span>
          ))}
          <span className="hidden text-ink/25 sm:inline">·</span>
          <span className="hidden text-ink/35 sm:inline">
            اضغط طاولة متاحة لفتح طلب جديد، أو طاولة مشغولة لمتابعة طلبها.
          </span>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/30" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="رقم الطاولة أو رقم الطلب…"
            className="field bg-white/70 py-2 pr-8 text-[11px]"
          />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
        {filtered.map((table) => {
          const tone = TABLE_TONE[table.status];
          const order = table.activeOrder;
          return (
            <button
              key={table.id}
              type="button"
              onClick={() => openTable(table)}
              className={clsx(
                "relative flex min-h-[142px] flex-col justify-between rounded-2xl border p-3 text-right transition",
                tone.card
              )}
              title={TABLE_STATUS_HINT[table.status]}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className={clsx("font-display text-3xl leading-none tabular-nums", tone.number)}>
                    {num(table.number)}
                  </span>
                  <span className="mt-0.5 block text-[9px] font-semibold text-ink/35">
                    {table.label ?? "طاولة"}
                  </span>
                </div>
                <span
                  className={clsx(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold",
                    tone.badge
                  )}
                >
                  <span className={clsx("h-1.5 w-1.5 rounded-full", tone.dot)} />
                  {TABLE_STATUS_LABEL[table.status]}
                </span>
              </div>

              {order ? (
                <div className="mt-2 rounded-xl bg-white/70 px-2.5 py-2 text-[10px] text-ink/60">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">#{num(order.orderNumber)}</span>
                    <span className="font-bold tabular-nums text-ink">
                      {money(order.totalMinor)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[9px] text-ink/40">
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="h-2.5 w-2.5" /> {timeAgo(order.createdAt)}
                    </span>
                    <span>{num(order.itemsCount)} بنود</span>
                  </div>
                  {order.pendingAdditionCount > 0 ? (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-sumac px-1.5 py-0.5 text-[8px] font-bold text-toum">
                      +{num(order.pendingAdditionCount)} إضافات بانتظار التأكيد
                    </span>
                  ) : null}
                </div>
              ) : (
                <div className="mt-2 flex flex-1 flex-col items-center justify-center gap-1 text-center text-ink/30">
                  <Utensils className="h-4 w-4" />
                  <span className="text-[9px] font-semibold">اضغط لفتح طلب</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="surface mt-6 flex flex-col items-center gap-3 bg-white/70 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ink/5 text-ink/25">
            <Grid3X3 className="h-6 w-6" />
          </span>
          <p className="text-sm font-bold text-ink/55">لا توجد طاولات مطابقة</p>
          <p className="text-xs text-ink/35">جرّب تغيير التصنيف أو مسح البحث.</p>
        </div>
      ) : null}

      {pos ? (
        <PosPanel
          key={pos.key}
          menu={menu}
          tables={tables}
          initialChannel={pos.channel}
          initialTableId={pos.tableId}
          onClose={() => setPos(null)}
          onCreated={(orderId) => void handleCreated(orderId)}
          notify={notify}
        />
      ) : null}

      {activeOrderId ? (
        <div className="fixed inset-0 z-40 flex flex-col bg-ink/55 backdrop-blur-[2px]">
          <div className="mx-auto flex h-[100dvh] w-full max-w-[1150px] flex-col overflow-hidden bg-[#f1ebdd] shadow-2xl sm:my-3 sm:h-[calc(100dvh-1.5rem)] sm:rounded-[2rem]">
            <header className="flex items-center justify-between gap-3 border-b border-ink/10 bg-white/80 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-saffron">
                  <Utensils className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[10px] font-semibold text-sumac">متابعة الطلب وتحصيله</p>
                  <h2 className="text-lg leading-tight">
                    {detail
                      ? detail.order.channel === "DELIVERY"
                        ? `طلب توصيل #${num(detail.order.orderNumber)}`
                        : `طاولة ${num(detail.order.tableNumber ?? 0)} · #${num(detail.order.orderNumber)}`
                      : "تحميل الطلب…"}
                  </h2>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => void refreshAll()} className="btn-ghost btn-sm">
                  <RefreshCw className="h-3.5 w-3.5" /> تحديث
                </button>
                <button
                  type="button"
                  onClick={closeOrder}
                  aria-label="إغلاق الطلب"
                  className="grid h-9 w-9 place-items-center rounded-xl border border-ink/12 bg-white text-ink/55 transition hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
              {detailError ? (
                <div className="surface bg-white/80 px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-sumac">{detailError}</p>
                  <button
                    type="button"
                    onClick={() => setDetailTick((tick) => tick + 1)}
                    className="btn-ghost btn-sm mt-3"
                  >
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
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          className={clsx(
            "fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 animate-pop rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-2xl",
            toast.tone === "error" ? "bg-sumac text-toum" : "bg-ink text-toum"
          )}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  tone,
  active,
  onClick
}: {
  label: string;
  value: number;
  icon: typeof Grid3X3;
  tone: "ink" | "parsley" | "saffron" | "sumac";
  active: boolean;
  onClick: () => void;
}) {
  const tones = {
    ink: "bg-ink/8 text-ink/60",
    parsley: "bg-parsley/12 text-parsley",
    saffron: "bg-saffron/18 text-[#8a5a05]",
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
