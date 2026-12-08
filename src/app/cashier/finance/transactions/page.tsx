import { redirect } from "next/navigation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote } from "lucide-react";
import { getSession } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { listPaymentMethods, listTransactions } from "@/modules/finance/service";
import { FINANCIAL_TX_LABEL } from "@/lib/finance";
import { formatDateTime, moneyWithCurrency, num } from "@/lib/money";
import {
  Badge,
  EmptyState,
  FinancePageHeader,
  SectionCard,
  StatCard
} from "@/components/finance/ui";
import { RefundForm } from "@/components/finance/RefundForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "الحركات المالية",
  robots: { index: false, follow: false }
};

export default async function FinanceTransactionsPage({
  searchParams
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    type?: string;
    paymentMethodKey?: string;
    search?: string;
  }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const filters = await searchParams;
  const [result, methods] = await Promise.all([
    listTransactions(user.branchId, {
      from: filters.from || undefined,
      to: filters.to || undefined,
      type: filters.type || undefined,
      paymentMethodKey: filters.paymentMethodKey || undefined,
      search: filters.search || undefined,
      limit: 200
    }),
    listPaymentMethods(user.branchId)
  ]);

  return (
    <div>
      <FinancePageHeader
        title="الحركات المالية"
        subtitle="السجل الموحّد غير القابل للحذف — كل مبيعة ومصروف وإيداع وسحب واسترجاع وتعديل في مكان واحد."
        actions={
          <form action="/cashier/finance/transactions" className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="label mb-1 block">من</span>
              <input type="date" name="from" defaultValue={filters.from} className="field w-36 py-2 text-xs" />
            </label>
            <label className="block">
              <span className="label mb-1 block">إلى</span>
              <input type="date" name="to" defaultValue={filters.to} className="field w-36 py-2 text-xs" />
            </label>
            <label className="block">
              <span className="label mb-1 block">النوع</span>
              <select name="type" defaultValue={filters.type ?? ""} className="field w-40 py-2 text-xs">
                <option value="">الكل</option>
                <option value="SALE">تحصيل مبيعات</option>
                <option value="REFUND">استرجاع</option>
                <option value="EXPENSE">مصروف</option>
                <option value="CASH_DEPOSIT">إيداع نقدي</option>
                <option value="CASH_WITHDRAWAL">سحب نقدي</option>
                <option value="ADJUSTMENT">تسوية</option>
              </select>
            </label>
            <label className="block">
              <span className="label mb-1 block">وسيلة الدفع</span>
              <select
                name="paymentMethodKey"
                defaultValue={filters.paymentMethodKey ?? ""}
                className="field w-36 py-2 text-xs"
              >
                <option value="">الكل</option>
                {methods.map((method) => (
                  <option key={method.id} value={method.key}>
                    {method.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label mb-1 block">بحث</span>
              <input
                name="search"
                defaultValue={filters.search}
                placeholder="مرجع أو وصف"
                className="field w-36 py-2 text-xs"
              />
            </label>
            <button type="submit" className="btn-ink btn-sm">
              تصفية
            </button>
          </form>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="إجمالي الداخل"
          value={moneyWithCurrency(result.totals.inMinor)}
          hint={`${num(result.total)} حركة مطابقة`}
          icon={ArrowDownLeft}
          tone="positive"
        />
        <StatCard
          label="إجمالي الخارج"
          value={moneyWithCurrency(result.totals.outMinor)}
          hint="مصروفات ومرتجعات وسحوبات"
          icon={ArrowUpRight}
          tone="negative"
        />
        <StatCard
          label="صافي أثر النقد"
          value={moneyWithCurrency(result.totals.cashDeltaMinor)}
          hint="التغير الفعلي في الصندوق النقدي"
          icon={Banknote}
          tone="cash"
        />
        <StatCard
          label="عدد الحركات"
          value={num(result.total)}
          hint="مصدر التقارير المالية الموحّد"
          icon={ArrowLeftRight}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_0.9fr]">
        <SectionCard title="سجل الحركات" subtitle="مرتّب من الأحدث إلى الأقدم." padded={false}>
          {result.items.length === 0 ? (
            <EmptyState
              title="لا توجد حركات مطابقة"
              hint="ستظهر الحركات تلقائياً عند تسجيل أول مبيعة أو مصروف أو إيداع."
            />
          ) : (
            <div className="scroll-x">
              <table className="w-full min-w-[820px] text-right text-xs">
                <thead className="bg-ink/[0.03] text-[10px] text-ink/45">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">الوقت</th>
                    <th className="px-4 py-2.5 font-semibold">النوع</th>
                    <th className="px-4 py-2.5 font-semibold">الوصف / المرجع</th>
                    <th className="px-4 py-2.5 font-semibold">الوسيلة</th>
                    <th className="px-4 py-2.5 font-semibold">المبلغ</th>
                    <th className="px-4 py-2.5 font-semibold">أثر النقد</th>
                    <th className="px-4 py-2.5 font-semibold">المستخدم</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((transaction) => (
                    <tr key={transaction.id} className="border-t border-ink/8 align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-[10px] text-ink/50 tabular-nums">
                        {formatDateTime(transaction.occurredAt)}
                        <span className="mt-0.5 block text-ink/30">{transaction.businessDate}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            transaction.type === "SALE"
                              ? "positive"
                              : transaction.type === "REFUND" || transaction.type === "EXPENSE"
                                ? "negative"
                                : "muted"
                          }
                        >
                          {transaction.typeLabel}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{transaction.description ?? "—"}</p>
                        <p className="mt-0.5 text-[10px] text-ink/35">
                          {transaction.reference}
                          {transaction.orderNumber
                            ? ` · طلب ${num(transaction.orderNumber)}`
                            : transaction.expenseDescription
                              ? ` · ${transaction.expenseDescription}`
                              : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="chip text-[10px]">{transaction.paymentMethodName ?? "—"}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums">
                        <span className={transaction.direction === "IN" ? "text-parsley" : "text-sumac"}>
                          {transaction.direction === "IN" ? "+" : "−"} {moneyWithCurrency(transaction.amountMinor)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                        {transaction.cashDeltaMinor === 0 ? (
                          <span className="text-ink/30">—</span>
                        ) : (
                          <span
                            className={
                              transaction.cashDeltaMinor > 0 ? "font-semibold text-parsley" : "font-semibold text-sumac"
                            }
                          >
                            {transaction.cashDeltaMinor > 0 ? "+" : "−"}{" "}
                            {moneyWithCurrency(Math.abs(transaction.cashDeltaMinor))}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink/55">{transaction.actorName ?? "النظام"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <div className="space-y-4">
          {user.permissions.includes(PERMISSIONS.FINANCE_REFUND) ? (
            <RefundForm />
          ) : (
            <SectionCard title="استرجاع الطلبات" subtitle="يتطلب صلاحية استرجاع مالي.">
              <p className="text-[11px] text-ink/45">لا تملك صلاحية استرجاع الطلبات المدفوعة.</p>
            </SectionCard>
          )}

          <SectionCard title="مفاتيح السجل" subtitle="أنواع الحركات المعتمدة.">
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(FINANCIAL_TX_LABEL).map(([key, label]) => (
                <span key={key} className="chip text-[10px]">
                  {label}
                </span>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
