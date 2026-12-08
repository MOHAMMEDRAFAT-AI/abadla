import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  CreditCard,
  ReceiptText,
  ShoppingBag,
  UsersRound,
  Wallet
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDailySummary } from "@/modules/finance/service";
import { formatBusinessDate } from "@/lib/finance";
import { formatTime, moneyWithCurrency, num } from "@/lib/money";
import {
  Badge,
  EmptyState,
  FinancePageHeader,
  ProgressBar,
  SectionCard,
  StatCard
} from "@/components/finance/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "الإدارة المالية",
  robots: { index: false, follow: false }
};

export default async function FinanceDashboardPage({
  searchParams
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await getSession();
  if (!user) return null;
  const { date } = await searchParams;
  const summary = await getDailySummary(user.branchId, date);

  return (
    <div>
      <FinancePageHeader
        title="الملخص المالي"
        subtitle={`${formatBusinessDate(summary.businessDate)} — كل الأرقام محسوبة تلقائياً من المدفوعات والمصروفات والحركات المالية المسجلة.`}
        actions={
          <form action="/cashier/finance" className="flex items-end gap-2">
            <label className="block">
              <span className="label mb-1 block">يوم العمل</span>
              <input
                type="date"
                name="date"
                defaultValue={summary.businessDate}
                className="field w-40 py-2 text-xs"
              />
            </label>
            <button type="submit" className="btn-ink btn-sm">
              عرض
            </button>
          </form>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="إجمالي المبيعات المحصلة"
          value={moneyWithCurrency(summary.salesMinor)}
          hint={`${num(summary.paidOrdersCount)} فاتورة مدفوعة`}
          icon={ShoppingBag}
          tone="default"
        />
        <StatCard
          label="صافي المقبوضات بعد المصروفات"
          value={moneyWithCurrency(summary.netCollectionsMinor)}
          hint={`المرتجعات: ${moneyWithCurrency(summary.refundsMinor)}`}
          icon={Banknote}
          tone={summary.netCollectionsMinor >= 0 ? "positive" : "negative"}
        />
        <StatCard
          label="إجمالي المصروفات"
          value={moneyWithCurrency(summary.expensesMinor)}
          hint={`نقداً ${moneyWithCurrency(summary.cashExpensesMinor)} · إلكترونياً ${moneyWithCurrency(summary.electronicExpensesMinor)}`}
          icon={ReceiptText}
          tone="negative"
        />
        <StatCard
          label="رصيد الصندوق النقدي المتوقع"
          value={moneyWithCurrency(summary.expectedCashMinor)}
          hint={`رصيد الافتتاح ${moneyWithCurrency(summary.openingBalanceMinor)}`}
          icon={Wallet}
          tone="cash"
        />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="المبيعات النقدية"
          value={moneyWithCurrency(summary.cashSalesMinor)}
          hint="دخلت الصندوق النقدي"
          icon={Banknote}
          tone="cash"
        />
        <StatCard
          label="المبيعات الإلكترونية"
          value={moneyWithCurrency(summary.salesMinor - summary.cashSalesMinor)}
          hint="بنك فلسطين · جوال بي · بال بي"
          icon={CreditCard}
          tone="electronic"
        />
        <StatCard
          label="عدد الطلبات"
          value={num(summary.ordersCount)}
          hint={`غير مدفوعة: ${num(summary.unpaidOrdersCount)}`}
          icon={CalendarDays}
        />
        <StatCard
          label="متوسط قيمة الفاتورة"
          value={moneyWithCurrency(summary.averageInvoiceMinor)}
          hint={`${num(summary.paidOrdersCount)} فاتورة محصلة`}
          icon={ShoppingBag}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <SectionCard
          title="توزيع وسائل الدفع"
          subtitle="صافي التحصيل بعد خصم المرتجعات — لا تظهر أرصدة الحسابات الشخصية."
        >
          {summary.methodBreakdown.length === 0 ? (
            <EmptyState title="لا توجد مقبوضات مسجلة لهذا اليوم" hint="ستظهر وسائل الدفع تلقائياً عند تسجيل أول عملية دفع." />
          ) : (
            <div className="space-y-3">
              {summary.methodBreakdown.map((method) => (
                <div key={method.key}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      {method.isCash ? <Banknote className="h-3.5 w-3.5 text-saffron" /> : <CreditCard className="h-3.5 w-3.5 text-ink/45" />}
                      {method.name}
                    </span>
                    <span className="tabular-nums text-ink/60">
                      {moneyWithCurrency(method.amountMinor)}
                      <span className="mr-1.5 text-[10px] text-ink/35">{method.percent.toFixed(1)}%</span>
                    </span>
                  </div>
                  <ProgressBar percent={method.percent} tone={method.isCash ? "saffron" : "ink"} />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="مسؤولية الصندوق الآن"
          subtitle="صندوق مركزي واحد يتنقل بين الموظفين دون تصفير."
          actions={
            <Link href="/cashier/finance/cash" className="btn-ghost btn-sm">
              إدارة الصندوق
            </Link>
          }
        >
          {summary.lastShift ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-saffron">
                    <UsersRound className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold">{summary.lastShift.employeeName}</p>
                    <p className="text-[10px] text-ink/45">
                      {summary.lastShift.status === "OPEN" ? "مسؤول حالياً" : "آخر مسؤول"} · بدأ {formatTime(summary.lastShift.openedAt)}
                    </p>
                  </div>
                </div>
                <Badge tone={summary.lastShift.status === "OPEN" ? "positive" : "muted"}>
                  {summary.lastShift.status === "OPEN" ? "مفتوح" : "مسلَّم"}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl bg-toum/70 px-3 py-2">
                  <p className="text-ink/40">المبيعات خلال المسؤولية</p>
                  <p className="mt-1 font-bold tabular-nums">{moneyWithCurrency(summary.lastShift.totals.salesMinor)}</p>
                </div>
                <div className="rounded-xl bg-toum/70 px-3 py-2">
                  <p className="text-ink/40">النقد المتوقع عند التسليم</p>
                  <p className="mt-1 font-bold tabular-nums">
                    {moneyWithCurrency(summary.lastShift.expectedClosingMinor ?? summary.expectedCashMinor)}
                  </p>
                </div>
              </div>
              {summary.lastShift.countedClosingMinor !== null ? (
                <div className="flex items-center justify-between rounded-xl border border-ink/10 px-3 py-2 text-[11px]">
                  <span className="text-ink/50">الفرق عند التسليم</span>
                  <span
                    className={
                      (summary.lastShift.closingDifferenceMinor ?? 0) === 0
                        ? "font-bold text-parsley"
                        : "font-bold text-sumac"
                    }
                  >
                    {moneyWithCurrency(summary.lastShift.closingDifferenceMinor ?? 0)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="لم يفتح أي موظف مسؤولية الصندوق بعد"
              hint="افتح الصندوق وسجّل رصيد الافتتاح ثم ابدأ استلام الموظفين."
            />
          )}
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <SectionCard title="المصروفات حسب المجموعة" subtitle="المواد الغذائية والتشغيلية والإدارية.">
          {summary.expensesByGroup.length === 0 ? (
            <EmptyState title="لا توجد مصروفات مسجلة لهذا اليوم" />
          ) : (
            <div className="space-y-3">
              {summary.expensesByGroup.map((group) => (
                <div key={group.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold">{group.name}</span>
                    <span className="tabular-nums text-ink/60">{moneyWithCurrency(group.amountMinor)}</span>
                  </div>
                  <ProgressBar percent={group.percent} tone="sumac" />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="فروقات نقدية مسجلة"
          subtitle="تُحفظ الفروقات في سجل التسليم ولا تُعدّل الرصيد تلقائياً."
        >
          {summary.differences.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-parsley/10 px-3 py-3 text-xs font-semibold text-parsley">
              <Badge tone="positive">لا فروقات</Badge>
              جميع عمليات التسليم مطابقة أو لم يُدخل مبلغ فعلي.
            </div>
          ) : (
            <div className="space-y-2">
              {summary.differences.map((difference) => (
                <div
                  key={difference.shiftId}
                  className="flex items-center justify-between rounded-xl border border-sumac/20 bg-sumac/5 px-3 py-2 text-[11px]"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-sumac">
                    <AlertTriangle className="h-3.5 w-3.5" /> {difference.employeeName}
                  </span>
                  <span className="tabular-nums">
                    {moneyWithCurrency(difference.differenceMinor)} · {formatTime(difference.closedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/cashier/finance/expenses", label: "تسجيل مصروف", icon: ReceiptText },
          { href: "/cashier/finance/transactions", label: "سجل الحركات", icon: ArrowLeftRight },
          { href: "/cashier/finance/reports", label: "التقارير الشهرية", icon: CalendarDays },
          { href: "/cashier/finance/closing", label: "إغلاق اليوم", icon: Wallet }
        ].map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              className="flex items-center justify-between rounded-2xl border border-ink/10 bg-white/70 px-4 py-3 text-xs font-semibold transition hover:border-ink/25 hover:bg-white"
            >
              <span className="inline-flex items-center gap-2">
                <Icon className="h-4 w-4 text-sumac" /> {link.label}
              </span>
              <span className="text-ink/30">←</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
