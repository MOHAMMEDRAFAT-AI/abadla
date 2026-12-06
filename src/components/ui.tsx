"use client";

import { useEffect } from "react";
import { Minus, Plus, X } from "lucide-react";
import clsx from "clsx";
import { ORDER_STATUS_LABEL } from "@/lib/constants";

export function Brand({
  tone = "light",
  compact = false,
  href = "/"
}: {
  tone?: "light" | "dark";
  compact?: boolean;
  href?: string;
}) {
  return (
    <a href={href} className="group inline-flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/mark.svg"
        alt=""
        className={clsx("rounded-2xl", compact ? "h-9 w-9" : "h-11 w-11")}
      />
      <span className="leading-none">
        <span
          className={clsx(
            "block font-display",
            compact ? "text-xl" : "text-2xl md:text-[1.7rem]",
            tone === "dark" ? "text-ink" : "text-toum"
          )}
        >
          شاورما العبادلة
        </span>
        <span
          className={clsx(
            "mt-1 block text-[10px] tracking-[0.18em]",
            tone === "dark" ? "text-ink/45" : "text-toum/45"
          )}
        >
          على الفحم · من القلب
        </span>
      </span>
    </a>
  );
}

export function StatusPill({
  status,
  label,
  className
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const styles =
    status === "PENDING_CONFIRMATION"
      ? "bg-saffron/18 text-[#8a5a05] border-saffron/40"
      : status === "CONFIRMED"
        ? "bg-parsley/12 text-parsley border-parsley/30"
        : status === "PAID"
          ? "bg-sumac/10 text-sumac border-sumac/30"
          : "bg-ink/8 text-ink/60 border-ink/15";

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        styles,
        className
      )}
    >
      <span
        className={clsx(
          "h-1.5 w-1.5 rounded-full",
          status === "PENDING_CONFIRMATION"
            ? "bg-saffron"
            : status === "CONFIRMED"
              ? "bg-parsley"
              : status === "PAID"
                ? "bg-sumac"
                : "bg-ink/40"
        )}
      />
      {label ?? ORDER_STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function QtyStepper({
  value,
  onChange,
  min = 1,
  max = 50,
  size = "md"
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "md";
}) {
  const btn =
    size === "sm"
      ? "h-7 w-7 rounded-lg"
      : "h-9 w-9 rounded-xl";
  return (
    <div className="inline-flex items-center gap-1 rounded-2xl border border-ink/12 bg-white p-1">
      <button
        type="button"
        aria-label="تقليل الكمية"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className={clsx(
          "grid place-items-center text-ink/70 transition hover:bg-toum disabled:opacity-30",
          btn
        )}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-7 text-center text-sm font-bold tabular-nums">{value}</span>
      <button
        type="button"
        aria-label="زيادة الكمية"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className={clsx(
          "grid place-items-center bg-saffron/15 text-ink transition hover:bg-saffron/30 disabled:opacity-30",
          btn
        )}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide = false
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        className={clsx(
          "animate-sheet flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[2rem] bg-toum shadow-2xl sm:rounded-[2rem]",
          wide ? "sm:max-w-4xl" : "sm:max-w-lg"
        )}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink/10 px-5 py-4">
          <div>
            <h2 className="text-xl text-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs text-ink/50">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ink/10 bg-white/70 text-ink/60 transition hover:bg-white hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer ? (
          <div className="border-t border-ink/10 bg-toum/95 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
