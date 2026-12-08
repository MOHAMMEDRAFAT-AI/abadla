import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

export function FinancePageHeader({
  title,
  subtitle,
  actions
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-[10px] font-bold tracking-[0.16em] text-sumac">الإدارة المالية</p>
        <h1 className="mt-1 text-2xl sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink/50">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default"
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "cash" | "positive" | "negative" | "electronic";
}) {
  const tones: Record<string, string> = {
    default: "border-ink/10 bg-white/80",
    cash: "border-saffron/40 bg-saffron/10",
    positive: "border-parsley/30 bg-parsley/10",
    negative: "border-sumac/25 bg-sumac/8",
    electronic: "border-ink/10 bg-ink/[0.035]"
  };
  const iconTones: Record<string, string> = {
    default: "bg-ink/8 text-ink/60",
    cash: "bg-saffron text-ink",
    positive: "bg-parsley text-toum",
    negative: "bg-sumac text-toum",
    electronic: "bg-ink text-saffron"
  };

  return (
    <div className={clsx("rounded-2xl border p-4 shadow-[0_18px_40px_-36px_rgba(23,19,16,.5)]", tones[tone])}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-ink/45">{label}</p>
          <p className="mt-1.5 font-display text-xl leading-none tabular-nums sm:text-2xl">{value}</p>
          {hint ? <p className="mt-1.5 text-[10px] leading-relaxed text-ink/40">{hint}</p> : null}
        </div>
        {Icon ? (
          <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-xl", iconTones[tone])}>
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className,
  padded = true
}: {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={clsx("overflow-hidden rounded-2xl border border-ink/10 bg-white/80", className)}>
      {title || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 px-4 py-3">
          <div>
            {title ? <h2 className="text-base font-bold">{title}</h2> : null}
            {subtitle ? <p className="mt-0.5 text-[10px] text-ink/45">{subtitle}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className={padded ? "p-4" : ""}>{children}</div>
    </section>
  );
}

export function ProgressBar({
  percent,
  tone = "saffron"
}: {
  percent: number;
  tone?: "saffron" | "parsley" | "sumac" | "ink";
}) {
  const tones: Record<string, string> = {
    saffron: "bg-saffron",
    parsley: "bg-parsley",
    sumac: "bg-sumac",
    ink: "bg-ink"
  };
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/8">
      <div
        className={clsx("h-full rounded-full transition-all", tones[tone])}
        style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
      />
    </div>
  );
}

export function Badge({
  children,
  tone = "default"
}: {
  children: React.ReactNode;
  tone?: "default" | "positive" | "negative" | "warning" | "muted";
}) {
  const tones: Record<string, string> = {
    default: "border-ink/15 bg-ink/5 text-ink/60",
    positive: "border-parsley/30 bg-parsley/10 text-parsley",
    negative: "border-sumac/25 bg-sumac/10 text-sumac",
    warning: "border-saffron/40 bg-saffron/15 text-[#8a5a05]",
    muted: "border-ink/10 bg-white text-ink/45"
  };
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold", tones[tone])}>
      {children}
    </span>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-ink/5">
        <Inbox className="h-5 w-5 text-ink/25" />
      </span>
      <p className="text-xs font-semibold text-ink/55">{title}</p>
      {hint ? <p className="max-w-xs text-[10px] leading-relaxed text-ink/35">{hint}</p> : null}
    </div>
  );
}

export function DateRangeForm({
  action,
  from,
  to,
  extra
}: {
  action: string;
  from?: string;
  to?: string;
  extra?: React.ReactNode;
}) {
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="block">
        <span className="label mb-1 block">من</span>
        <input type="date" name="from" defaultValue={from} className="field w-40 py-2 text-xs" />
      </label>
      <label className="block">
        <span className="label mb-1 block">إلى</span>
        <input type="date" name="to" defaultValue={to} className="field w-40 py-2 text-xs" />
      </label>
      {extra}
      <button type="submit" className="btn-ink btn-sm">
        تطبيق
      </button>
    </form>
  );
}
