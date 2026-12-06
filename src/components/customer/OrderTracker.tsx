"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Banknote, Bell, Check, ChefHat, Clock3, Flame, MapPin, Phone, Plus, ReceiptText, Truck, UserRound, Utensils, ArrowRight } from "lucide-react";
import { DELIVERY_STATUS_LABEL } from "@/lib/constants";
import type { PublicOrderView } from "@/modules/ordering/types";
import { formatTime, moneyWithCurrency, num, timeAgo } from "@/lib/money";
import { Brand, StatusPill } from "@/components/ui";

const STEPS = [
  { key: "PENDING_CONFIRMATION", title: "أُرسل الطلب", hint: "بانتظار مراجعة الكاشير" },
  { key: "CONFIRMED", title: "تم التأكيد", hint: "فاتورتك معتمدة وجاهزة" },
  { key: "DELIVERED", title: "تم التسليم", hint: "بالهناء والشفاء" },
  { key: "PAID", title: "تم الدفع", hint: "شكراً لزيارتكم" }
];

const DELIVERY_STEPS = [
  { key: "PENDING", title: "تم استلام الطلب", hint: "بانتظار قبول الكاشير" },
  { key: "IN_PROGRESS", title: "قيد التجهيز", hint: "نحضّر طلبك على الفحم" },
  { key: "OUT_FOR_DELIVERY", title: "مع عامل الدليفري", hint: "الطلب في طريقه إليك" },
  { key: "COMPLETED", title: "تم التوصيل", hint: "بالهناء والشفاء" }
];

function stepIndex(status: string) {
  if (status === "PAID") return 3;
  if (status === "DELIVERED") return 2;
  if (status === "CONFIRMED") return 1;
  return 0;
}

function deliveryStepIndex(deliveryStatus: string | null) {
  if (deliveryStatus === "COMPLETED") return 3;
  if (deliveryStatus === "OUT_FOR_DELIVERY") return 2;
  if (deliveryStatus === "IN_PROGRESS") return 1;
  return 0;
}

export function OrderTracker({
  token,
  initialOrder
}: {
  token: string;
  initialOrder: PublicOrderView;
}) {
  const [order, setOrder] = useState(initialOrder);
  const [flash, setFlash] = useState(false);
  const [connected, setConnected] = useState(false);
  const orderRef = useRef(order);
  orderRef.current = order;

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(token)}`, {
        cache: "no-store"
      });
      if (!response.ok) return;
      const payload = (await response.json()) as { ok: boolean; data?: PublicOrderView };
      if (payload.ok && payload.data) {
        if (payload.data.status !== orderRef.current.status) {
          setFlash(true);
          setTimeout(() => setFlash(false), 900);
        }
        setOrder(payload.data);
      }
    } catch {
      /* سيُعاد المحاولة تلقائياً */
    }
  }, [token]);

  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource(
        `/api/realtime/stream?scope=order&token=${encodeURIComponent(token)}`
      );
      source.addEventListener("ready", () => setConnected(true));
      source.addEventListener("update", () => {
        setConnected(true);
        void refresh();
      });
      source.onerror = () => setConnected(false);
    } catch {
      setConnected(false);
    }

    const interval = setInterval(() => {
      void refresh();
    }, 10000);

    return () => {
      source?.close();
      clearInterval(interval);
    };
  }, [token, refresh]);

  const isDelivery = order.channel === "DELIVERY";
  const steps = isDelivery ? DELIVERY_STEPS : STEPS;
  const current = isDelivery ? deliveryStepIndex(order.deliveryStatus) : stepIndex(order.status);

  return (
    <div className="min-h-dvh bg-toum pb-16">
      <header className="bg-ink text-toum">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-4">
          <Brand compact />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-toum/12 px-3 py-1 text-[10px] text-toum/55">
            <span
              className={clsx(
                "h-1.5 w-1.5 rounded-full",
                connected ? "bg-parsley live-dot" : "bg-saffron"
              )}
            />
            {connected ? "تحديث لحظي" : "إعادة الاتصال…"}
          </span>
        </div>

        <div className="relative mx-auto max-w-2xl px-5 pb-9 pt-3 text-center">
          <div className="dot-grid absolute inset-x-0 top-0 h-40 opacity-40" aria-hidden />
          <div className="relative">
            <p className="text-[11px] text-toum/45">طلبك عند العبادلة</p>
            <p className="mt-1 font-display text-6xl leading-none text-saffron tabular-nums">
              {num(order.orderNumber)}
            </p>
            <div className="mt-3 flex items-center justify-center gap-2 text-xs text-toum/55">
              <span className="inline-flex items-center gap-1">
                {isDelivery ? (
                  <>
                    <Truck className="h-3.5 w-3.5" /> توصيل دليفري
                  </>
                ) : (
                  <>
                    <Utensils className="h-3.5 w-3.5" /> طاولة {num(order.tableNumber ?? 0)}
                  </>
                )}
              </span>
              <span className="text-toum/20">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock3 className="h-3.5 w-3.5" /> {formatTime(order.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-4 max-w-2xl px-4">
        <section
          className={clsx(
            "relative overflow-hidden rounded-[1.6rem] border bg-white p-5 shadow-[0_24px_70px_-45px_rgba(23,19,16,.7)] transition",
            flash ? "border-parsley/50" : "border-ink/10"
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill
                  status={
                    isDelivery
                      ? order.deliveryStatus === "COMPLETED"
                        ? "DELIVERED"
                        : order.deliveryStatus === "IN_PROGRESS" || order.deliveryStatus === "OUT_FOR_DELIVERY"
                          ? "CONFIRMED"
                          : "PENDING_CONFIRMATION"
                      : order.status
                  }
                  label={
                    isDelivery
                      ? DELIVERY_STATUS_LABEL[order.deliveryStatus ?? "PENDING"] ?? "توصيل"
                      : undefined
                  }
                />
                {isDelivery && order.paymentStatus === "PAID" ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-parsley/30 bg-parsley/12 px-2.5 py-1 text-[11px] font-semibold text-parsley">
                    <Banknote className="h-3 w-3" /> مدفوع عبر جوّال باي
                  </span>
                ) : null}
              </div>
              <h1 className="mt-3 text-2xl">
                {isDelivery
                  ? order.deliveryStatus === "COMPLETED"
                    ? "تم توصيل طلبك، بالهناء والشفاء"
                    : order.deliveryStatus === "OUT_FOR_DELIVERY"
                      ? "طلبك في الطريق إليك"
                      : order.deliveryStatus === "IN_PROGRESS"
                        ? "جارٍ تجهيز طلب التوصيل"
                        : order.paymentStatus === "PAID"
                          ? "تم الدفع — بانتظار قبول الكاشير"
                          : "بانتظار إتمام الدفع عبر جوّال باي"
                  : order.status === "PENDING_CONFIRMATION"
                    ? "طلبك وصل، وننتظر تأكيد الكاشير"
                    : order.status === "CONFIRMED"
                      ? "تم اعتماد طلبك — جارٍ تجهيزه"
                      : order.status === "PAID"
                        ? "تم الدفع، شكراً لزيارتكم"
                        : "تم تسليم طلبك، بالهناء والشفاء"}
              </h1>
              <p className="mt-1 text-xs text-ink/45">
                {isDelivery
                  ? order.driverName
                    ? `عامل التوصيل: ${order.driverName}`
                    : "سيتولى الكاشير قبول الطلب وإرساله مع عامل الدليفري."
                  : order.status === "PENDING_CONFIRMATION"
                    ? "يمكنك تعديل الطلب مع الكاشير قبل التأكيد."
                    : order.status === "CONFIRMED"
                      ? "يمكنك إضافة أصناف جديدة إلى طلبك قبل الدفع."
                      : order.status === "PAID"
                        ? `دُفع ${timeAgo(order.paidAt ?? order.createdAt)}`
                        : `سُلّم ${timeAgo(order.deliveredAt ?? order.createdAt)}`}
              </p>
            </div>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-saffron/15 text-saffron">
              {order.status === "PAID" ? (
                <Banknote className="h-5 w-5" />
              ) : order.status === "DELIVERED" ? (
                <Check className="h-5 w-5" strokeWidth={3} />
              ) : order.status === "CONFIRMED" ? (
                <ChefHat className="h-5 w-5" />
              ) : (
                <Clock3 className="h-5 w-5" />
              )}
            </span>
          </div>

          <ol className="mt-6 space-y-0">
            {steps.map((step, index) => {
              const done = index < current;
              const active = index === current;
              return (
                <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0">
                  {index < steps.length - 1 ? (
                    <span
                      className={clsx(
                        "absolute right-[13px] top-7 h-full w-px",
                        done ? "bg-parsley/50" : "bg-ink/10"
                      )}
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={clsx(
                      "relative z-10 mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[11px] font-bold",
                      done
                        ? "border-parsley bg-parsley text-toum"
                        : active
                          ? "border-saffron bg-saffron text-ink"
                          : "border-ink/15 bg-white text-ink/30"
                    )}
                  >
                    {done ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    ) : (
                      num(index + 1)
                    )}
                  </span>
                  <div className="flex flex-1 items-start justify-between gap-3">
                    <div>
                      <p
                        className={clsx(
                          "text-sm font-bold",
                          done || active ? "text-ink" : "text-ink/35"
                        )}
                      >
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink/40">{step.hint}</p>
                    </div>
                    <span className="text-[10px] tabular-nums text-ink/35">
                      {isDelivery
                        ? index === 0
                          ? formatTime(order.createdAt)
                          : index === 1 && order.deliveryStartedAt
                            ? formatTime(order.deliveryStartedAt)
                            : index === 2 && order.deliveryOutAt
                              ? formatTime(order.deliveryOutAt)
                              : index === 3 && order.deliveryCompletedAt
                                ? formatTime(order.deliveryCompletedAt)
                                : "—"
                        : index === 0
                          ? formatTime(order.createdAt)
                          : index === 1 && order.confirmedAt
                            ? formatTime(order.confirmedAt)
                            : index === 2 && order.deliveredAt
                              ? formatTime(order.deliveredAt)
                              : index === 3 && order.paidAt
                                ? formatTime(order.paidAt)
                                : "—"}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {isDelivery ? (
          <section className="mt-4 rounded-[1.6rem] border border-ink/10 bg-white p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-base">
                <Truck className="h-4 w-4 text-sumac" /> بيانات التوصيل
              </h2>
              {order.paymentStatus === "PAID" ? (
                <span className="rounded-full bg-parsley/12 px-2.5 py-0.5 text-[10px] font-bold text-parsley">
                  مدفوع عبر جوّال باي
                </span>
              ) : null}
            </div>
            <div className="grid gap-2.5 text-xs text-ink/75 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 shrink-0 text-ink/40" />
                <span>المستلم: <strong>{order.deliveryName ?? "—"}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-ink/40" />
                {order.deliveryPhone ? (
                  <a
                    href={`tel:${order.deliveryPhone}`}
                    dir="ltr"
                    className="font-bold text-sumac hover:underline"
                  >
                    {order.deliveryPhone}
                  </a>
                ) : (
                  <span>—</span>
                )}
              </div>
              <div className="flex items-start gap-2 sm:col-span-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink/40" />
                <span>العنوان: {order.deliveryAddress ?? "—"}</span>
              </div>
              {order.driverName ? (
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Truck className="h-4 w-4 shrink-0 text-parsley" />
                  <span>عامل الدليفري: <strong>{order.driverName}</strong></span>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {order.additionsPending ? (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-saffron/40 bg-saffron/15 px-4 py-3 text-xs font-semibold text-[#8a5a05]">
            <Bell className="h-4 w-4 shrink-0" />
            تم إرسال إضافاتك الجديدة وهي بانتظار تأكيد الكاشير.
          </div>
        ) : null}

        <section className="mt-4 overflow-hidden rounded-[1.6rem] border border-ink/10 bg-white">
          <div className="flex items-center justify-between border-b border-dashed border-ink/12 px-5 py-3">
            <h2 className="inline-flex items-center gap-2 text-base">
              <ReceiptText className="h-4 w-4 text-sumac" /> تفاصيل الطلب
            </h2>
            <span className="text-[11px] text-ink/40">{num(order.items.length)} بنود</span>
          </div>

          <ul className="divide-y divide-ink/6 px-5">
            {order.items.map((item) => (
              <li key={item.id} className="flex gap-3 py-4">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-toum text-xs font-bold text-ink/70 tabular-nums">
                  ×{num(item.quantity)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{item.name}</p>
                  {item.options.length > 0 ? (
                    <p className="mt-0.5 text-[11px] text-ink/45">
                      {item.options.map((option) => option.name).join(" · ")}
                    </p>
                  ) : null}
                  {item.note ? (
                    <p className="mt-1 text-[11px] text-sumac">«{item.note}»</p>
                  ) : null}
                </div>
                <span className="shrink-0 text-xs font-semibold tabular-nums">
                  {moneyWithCurrency(item.lineTotalMinor)}
                </span>
              </li>
            ))}
          </ul>

          {order.note ? (
            <div className="mx-5 mb-4 rounded-xl bg-saffron/10 px-3 py-2 text-[11px] text-ink/65">
              <span className="font-bold">ملاحظة الطلب: </span>
              {order.note}
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-ink/10 bg-toum/50 px-5 py-4">
            <span className="text-sm text-ink/55">الإجمالي</span>
            <span className="font-display text-2xl tabular-nums">
              {moneyWithCurrency(order.totalMinor)}
            </span>
          </div>
        </section>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          {order.canAddItems ? (
            <a href={`/?add=${encodeURIComponent(token)}`} className="btn-saffron flex-1">
              <Plus className="h-4 w-4" /> إضافة أصناف للطلب
            </a>
          ) : null}
          <a href="/" className="btn-ink flex-1">
            <ArrowRight className="h-4 w-4" /> طلب جديد
          </a>
          <a href="/#menu" className="btn-ghost flex-1">
            تصفح القائمة
          </a>
        </div>

        {!isDelivery && order.status !== "PAID" ? (
          <p className="mt-5 text-center text-[11px] text-ink/50">
            يمكنك العودة لهذه الصفحة في أي وقت من القائمة الرئيسية عبر رقم الطاولة والرمز السري.
          </p>
        ) : null}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[10px] text-ink/35">
          <Flame className="h-3 w-3 text-sumac" />
          تحديث تلقائي لحالة الطلب — لا حاجة لتحديث الصفحة.
        </p>
      </main>
    </div>
  );
}
