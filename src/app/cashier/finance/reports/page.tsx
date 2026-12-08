import { redirect } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarCheck2,
  CreditCard,
  ReceiptText,
  TrendingUp,
  UsersRound
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { getMonthlyReport } from "@/modules/finance/service";
import { EXPENSE_GROUP_LABEL, formatBusinessDate } from "@/lib/finance";
import { moneyWithCurrency, num } from "@/lib/money";
import {
  EmptyState,
  FinancePageHeader,
  ProgressBar,
  SectionCard,
  StatCard
} from "@/components/finance/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "التقارير المالية",
  robots: { index: false, follow: false }
};

function changeLabel(percent: number | null) {
  if (percent === null) return "لا مقارنة";
  return `${percent >= 0 ? "+" : ""}${percent.toFixed(1)}%`;
}

export default async function FinanceReportsPage({
  searchParams
}: {
  searchParams: Promise<{ month?: string; from?: string; to?: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const filters = await searchParams;
  const report = await getMonthlyReport(user.branchId, {
    month: filters.month || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined
  });

  const netPositive = report.netResultMinor >= 0;

  return (
    <div>
      <FinancePageHeader
        title="التقارير المالية"
        subtitle={`${formatBusinessDate(report.from)} — ${formatBusinessDate(report.to)} · تقرير المبيعات والمصروفات وصافي النتيجة مع مقارنة بالفترة السابقة.`}
        actions={
          <form action="/cashier/finance/reports" className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="label mb-1 block">الشهر</span>
              <input
                type="month"
                name="month"
                defaultValue={report.from.slice(0, 7)}
                className="field w-40 py-2 text-xs"
              />
            </label>
            <label className="block">
              <span className="label mb-1 block">من (اختياري)</span>
              <input type="date" name="from" defaultValue={filters.from} className="field w-36 py-2 text-xs" />
            </label>
            <label className="block">
              <span className="label mb-1 block">إلى (اختياري)</span>
              <input type="date" name="to" defaultValue={filters.to} className="field w-36 py-2 text-xs" />
            </label>
            <button type="submit" className="btn-ink btn-sm">
              عرض
            </button>
          </form>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="صافي المبيعات"
          value={moneyWithCurrency(report.revenue.netSalesMinor)}
          hint={`إجمالي ${moneyWithCurrency(report.revenue.salesMinor)} − مرتجعات ${moneyWithCurrency(report.revenue.refundsMinor)}`}
          icon={TrendingUp}
          tone="positive"
        />
        <StatCard
          label="إجمالي المصروفات"
          value={moneyWithCurrency(report.expenses.totalMinor)}
          hint={`${num(report.expenses.byCategory.length)} تصنيفاً مستخدماً`}
          icon={ReceiptText}
          tone="negative"
        />
        <StatCard
          label="صافي النتيجة"
          value={moneyWithCurrency(report.netResultMinor)}
          hint="صافي المبيعات − المصروفات"
          icon={Banknote}
          tone={netPositive ? "positive" : "negative"}
        />
        <StatCard
          label="عدد الفواتير المدفوعة"
          value={num(report.revenue.ordersCount)}
          hint={`متوسط الفاتورة ${moneyWithCurrency(report.revenue.averageInvoiceMinor)}`}
          icon={CalendarCheck2}
        />
      </div>

      {report.comparison ? (
        <SectionCard
          title="المقارنة بالفترة السابقة"
          subtitle={`${report.comparison.from} — ${report.comparison.to}`}
          className="mt-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                label: "صافي المبيعات",
                percent: report.comparison.revenueChangePercent,
                previous: moneyWithCurrency(report.comparison.previous.salesMinor)
              },
              {
                label: "المصروفات",
                percent: report.comparison.expensesChangePercent,
                previous: moneyWithCurrency(report.comparison.previous.expensesMinor)
              },
              {
                label: "صافي النتيجة",
                percent: report.comparison.netResultChangePercent,
                previous: moneyWithCurrency(report.comparison.previous.netResultMinor)
              }
            ].map((row) => {
              const positive = (row.percent ?? 0) >= 0;
              return (
                <div key={row.label} className="rounded-xl border border-ink/10 px-3 py-2.5">
                  <p className="text-[10px] text-ink/45">{row.label}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-bold tabular-nums">
                    {positive ? (
                      <ArrowUpRight className="h-3.5 w-3.5 text-parsley" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5 text-sumac" />
                    )}
                    <span className={positive ? "text-parsley" : "text-sumac"}>
                      {changeLabel(row.percent)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink/35">السابق: {row.previous}</p>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <SectionCard title="المبيعات حسب وسيلة الدفع" subtitle="صافي بعد خصم المرتجعات.">
          {report.revenue.byMethod.length === 0 ? (
            <EmptyState title="لا توجد مبيعات في هذه الفترة" />
          ) : (
            <div className="space-y-3">
              {report.revenue.byMethod.map((method) => (
                <div key={method.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      {method.isCash ? (
                        <Banknote className="h-3.5 w-3.5 text-saffron" />
                      ) : (
                        <CreditCard className="h-3.5 w-3.5 text-ink/40" />
                      )}
                      {method.name}
                    </span>
                    <span className="tabular-nums text-ink/60">{moneyWithCurrency(method.amountMinor)}</span>
                  </div>
                  <ProgressBar percent={method.percent} tone={method.isCash ? "saffron" : "ink"} />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="المبيعات حسب القناة" subtitle="داخل المطعم مقابل التوصيل.">
          {report.revenue.byChannel.length === 0 ? (
            <EmptyState title="لا توجد مبيعات في هذه الفترة" />
          ) : (
            <div className="space-y-3">
              {report.revenue.byChannel.map((channel) => (
                <div key={channel.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold">{channel.name}</span>
                    <span className="tabular-nums text-ink/60">{moneyWithCurrency(channel.amountMinor)}</span>
                  </div>
                  <ProgressBar percent={channel.percent} tone="parsley" />
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <SectionCard title="المصروفات حسب المجموعة" subtitle="غذائية وتشغيلية وإدارية.">
          {report.expenses.byGroup.length === 0 ? (
            <EmptyState title="لا توجد مصروفات في هذه الفترة" />
          ) : (
            <div className="space-y-3">
              {report.expenses.byGroup.map((group) => (
                <div key={group.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold">{EXPENSE_GROUP_LABEL[group.key] ?? group.name}</span>
                    <span className="tabular-nums text-ink/60">{moneyWithCurrency(group.amountMinor)}</span>
                  </div>
                  <ProgressBar percent={group.percent} tone="sumac" />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="أكبر تصنيفات المصروفات" subtitle="التصنيفات المستخدمة خلال الفترة.">
          {report.expenses.byCategory.length === 0 ? (
            <EmptyState title="لا توجد تصنيفات مستخدمة" />
          ) : (
            <div className="space-y-2">
              {report.expenses.byCategory.slice(0, 8).map((category) => (
                <div
                  key={category.key}
                  className="flex items-center justify-between rounded-xl border border-ink/8 px-3 py-2 text-xs"
                >
                  <span>
                    <span className="font-semibold">{category.name}</span>
                    <span className="mr-1.5 text-[10px] text-ink/35">
                      {EXPENSE_GROUP_LABEL[category.group] ?? category.group}
                    </span>
                  </span>
                  <span className="tabular-nums text-ink/60">{moneyWithCurrency(category.amountMinor)}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <SectionCard title="المصروفات حسب طريقة الدفع" subtitle="النقدي يخفض الصندوق، والإلكتروني لا يؤثر عليه.">
          {report.expenses.byMethod.length === 0 ? (
            <EmptyState title="لا توجد مصروفات" />
          ) : (
            <div className="space-y-3">
              {report.expenses.byMethod.map((method) => (
                <div key={method.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold">{method.name}</span>
                    <span className="tabular-nums text-ink/60">{moneyWithCurrency(method.amountMinor)}</span>
                  </div>
                  <ProgressBar percent={method.percent} tone={method.isCash ? "saffron" : "ink"} />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="المصروفات حسب الموظف" subtitle="من سجّل المصروف المعتمد.">
          {report.expenses.byEmployee.length === 0 ? (
            <EmptyState title="لا توجد بيانات" />
          ) : (
            <div className="space-y-2">
              {report.expenses.byEmployee.map((employee) => (
                <div
                  key={employee.key}
                  className="flex items-center justify-between rounded-xl border border-ink/8 px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <UsersRound className="h-3.5 w-3.5 text-ink/40" />
                    {employee.name}
                  </span>
                  <span className="tabular-nums text-ink/60">{moneyWithCurrency(employee.amountMinor)}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
