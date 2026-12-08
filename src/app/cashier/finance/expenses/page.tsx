import { redirect } from "next/navigation";
import { Banknote, ReceiptText, Wallet } from "lucide-react";
import { getSession } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import {
  listExpenseCategories,
  listExpenses,
  listPaymentMethods
} from "@/modules/finance/service";
import { getFinanceSettings } from "@/modules/finance/settings";
import { formatBusinessDate, toBusinessDate } from "@/lib/finance";
import { moneyWithCurrency, num } from "@/lib/money";
import {
  FinancePageHeader,
  SectionCard,
  StatCard
} from "@/components/finance/ui";
import { ExpenseManager } from "@/components/finance/ExpenseManager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "المصروفات",
  robots: { index: false, follow: false }
};

export default async function FinanceExpensesPage({
  searchParams
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    status?: string;
    categoryId?: string;
    paymentMethodKey?: string;
    search?: string;
  }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const filters = await searchParams;
  const settings = await getFinanceSettings(user.branchId);
  const today = toBusinessDate(new Date(), settings.businessDayStartHour, settings.timeZone);

  const [categories, methods, result] = await Promise.all([
    listExpenseCategories(user.branchId),
    listPaymentMethods(user.branchId),
    listExpenses(user.branchId, {
      from: filters.from || undefined,
      to: filters.to || undefined,
      status: filters.status || undefined,
      categoryId: filters.categoryId || undefined,
      paymentMethodKey: filters.paymentMethodKey || undefined,
      search: filters.search || undefined,
      limit: 200
    })
  ]);

  const approvedMinor = result.items
    .filter((expense) => expense.status === "APPROVED")
    .reduce((sum, expense) => sum + expense.amountMinor, 0);
  const cashMinor = result.items
    .filter((expense) => expense.status === "APPROVED" && expense.paymentMethodIsCash)
    .reduce((sum, expense) => sum + expense.amountMinor, 0);
  const pendingCount = result.items.filter((expense) => expense.status === "PENDING").length;

  return (
    <div>
      <FinancePageHeader
        title="المصروفات"
        subtitle={`${formatBusinessDate(today)} — تصنيفات غذائية وتشغيلية وإدارية قابلة للتعديل، مع اعتماد وإلغاء وحركات عكسية.`}
        actions={
          <form action="/cashier/finance/expenses" className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="label mb-1 block">من</span>
              <input type="date" name="from" defaultValue={filters.from} className="field w-36 py-2 text-xs" />
            </label>
            <label className="block">
              <span className="label mb-1 block">إلى</span>
              <input type="date" name="to" defaultValue={filters.to} className="field w-36 py-2 text-xs" />
            </label>
            <label className="block">
              <span className="label mb-1 block">الحالة</span>
              <select name="status" defaultValue={filters.status ?? ""} className="field w-32 py-2 text-xs">
                <option value="">الكل</option>
                <option value="APPROVED">معتمد</option>
                <option value="PENDING">بانتظار الاعتماد</option>
                <option value="REJECTED">مرفوض</option>
                <option value="CANCELLED">ملغى</option>
              </select>
            </label>
            <label className="block">
              <span className="label mb-1 block">بحث</span>
              <input
                name="search"
                defaultValue={filters.search}
                placeholder="وصف أو مورد"
                className="field w-40 py-2 text-xs"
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
          label="إجمالي المصروفات المعروضة"
          value={moneyWithCurrency(result.totalMinor)}
          hint={`${num(result.total)} مصروف`}
          icon={ReceiptText}
          tone="negative"
        />
        <StatCard
          label="المصروفات النقدية المعتمدة"
          value={moneyWithCurrency(cashMinor)}
          hint="تخفض رصيد الصندوق النقدي"
          icon={Banknote}
          tone="cash"
        />
        <StatCard
          label="المصروفات الإلكترونية"
          value={moneyWithCurrency(Math.max(0, approvedMinor - cashMinor))}
          hint="لا تؤثر على النقد"
          icon={Wallet}
          tone="electronic"
        />
        <StatCard
          label="بانتظار الاعتماد"
          value={num(pendingCount)}
          hint={settings.expenseAutoApprove ? "الاعتماد التلقائي مفعّل" : "تحتاج مراجعة المدير"}
          icon={ReceiptText}
          tone={pendingCount > 0 ? "negative" : "positive"}
        />
      </div>

      <div className="mt-4">
        <ExpenseManager
          categories={categories}
          methods={methods}
          expenses={result.items}
          totalMinor={result.totalMinor}
          canApprove={user.permissions.includes(PERMISSIONS.FINANCE_EXPENSE_APPROVE)}
          autoApprove={settings.expenseAutoApprove}
          defaultDate={today}
        />
      </div>

      <div className="mt-4">
        <SectionCard
          title="ملاحظة محاسبية"
          subtitle="تصنيفات المصروفات تُدار من صفحة الإعدادات المالية."
        >
          <p className="text-[11px] leading-relaxed text-ink/50">
            المصروف المعتمد يُنشئ حركة مالية واحدة. عند إلغائه تُسجَّل حركة تسوية عكسية مرتبطة بالأصل، ولا يُحذف السجل.
            الفروقات الزمنية محفوظة عبر يوم العمل المالي وليس منتصف الليل.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
