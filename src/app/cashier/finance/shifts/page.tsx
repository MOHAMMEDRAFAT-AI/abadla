import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ClipboardList, Clock3, UserRound } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listShifts } from "@/modules/finance/service";
import { moneyWithCurrency, num } from "@/lib/money";
import {
  Badge,
  EmptyState,
  FinancePageHeader,
  SectionCard,
  StatCard
} from "@/components/finance/ui";
import { ShiftSummaryCard } from "@/components/finance/CashDesk";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "الورديات والمسؤولية",
  robots: { index: false, follow: false }
};

export default async function FinanceShiftsPage({
  searchParams
}: {
  searchParams: Promise<{ from?: string; to?: string; status?: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const { from, to, status } = await searchParams;
  const shifts = await listShifts(user.branchId, {
    from: from || undefined,
    to: to || undefined,
    status: status || undefined,
    limit: 200
  });

  const salesMinor = shifts.reduce((sum, shift) => sum + shift.totals.salesMinor, 0);
  const differencesMinor = shifts.reduce(
    (sum, shift) => sum + Math.abs(shift.closingDifferenceMinor ?? 0),
    0
  );
  const openCount = shifts.filter((shift) => shift.status === "OPEN").length;

  return (
    <div>
      <FinancePageHeader
        title="الورديات والمسؤولية"
        subtitle="كل وردية هي فترة مسؤولية موظف عن الصندوق المركزي. تسليم الصندوق يغلق الوردية ويفتح أخرى بنفس الرصيد دون تصفير."
        actions={
          <form action="/cashier/finance/shifts" className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="label mb-1 block">من</span>
              <input type="date" name="from" defaultValue={from} className="field w-36 py-2 text-xs" />
            </label>
            <label className="block">
              <span className="label mb-1 block">إلى</span>
              <input type="date" name="to" defaultValue={to} className="field w-36 py-2 text-xs" />
            </label>
            <label className="block">
              <span className="label mb-1 block">الحالة</span>
              <select name="status" defaultValue={status ?? ""} className="field w-32 py-2 text-xs">
                <option value="">الكل</option>
                <option value="OPEN">مفتوحة</option>
                <option value="CLOSED">مغلقة</option>
              </select>
            </label>
            <button type="submit" className="btn-ink btn-sm">
              تصفية
            </button>
          </form>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="عدد الورديات"
          value={num(shifts.length)}
          hint={`${num(openCount)} مفتوحة الآن`}
          icon={ClipboardList}
        />
        <StatCard
          label="مبيعات الورديات المعروضة"
          value={moneyWithCurrency(salesMinor)}
          hint="مجموع المبيعات المحصلة داخل فترات المسؤولية"
          icon={Clock3}
          tone="positive"
        />
        <StatCard
          label="إجمالي الفروقات النقدية"
          value={moneyWithCurrency(differencesMinor)}
          hint="القيمة المطلقة للفروقات المحفوظة في سجل التسليم"
          icon={AlertTriangle}
          tone={differencesMinor === 0 ? "positive" : "negative"}
        />
        <StatCard
          label="المسؤول الحالي"
          value={openCount > 0 ? "مسؤولية مفتوحة" : "لا أحد"}
          hint={openCount > 0 ? "يمكن تسليم الصندوق من صفحة الصندوق" : "ابدأ استلام المسؤولية من صفحة الصندوق"}
          icon={UserRound}
          tone={openCount > 0 ? "positive" : "default"}
        />
      </div>

      <div className="mt-4 space-y-3">
        {shifts.length === 0 ? (
          <SectionCard>
            <EmptyState
              title="لا توجد ورديات مطابقة"
              hint="غيّر الفترة الزمنية أو ابدأ استلام المسؤولية من صفحة الصندوق."
            />
          </SectionCard>
        ) : (
          shifts.map((shift) => (
            <SectionCard
              key={shift.id}
              title={`وردية ${shift.employeeName}`}
              subtitle={`${shift.businessDate} · ${shift.status === "OPEN" ? "مسؤولية مفتوحة" : "مسلَّمة ومغلقة"}`}
              actions={
                <div className="flex items-center gap-2">
                  <Badge tone={shift.status === "OPEN" ? "positive" : "muted"}>
                    {shift.status === "OPEN" ? "مفتوحة" : "مغلقة"}
                  </Badge>
                  {shift.closingDifferenceMinor !== null && shift.closingDifferenceMinor !== 0 ? (
                    <Badge tone="negative">
                      فرق {moneyWithCurrency(shift.closingDifferenceMinor)}
                    </Badge>
                  ) : null}
                </div>
              }
            >
              <ShiftSummaryCard shift={shift} />
            </SectionCard>
          ))
        )}
      </div>

      <div className="mt-4 flex items-center justify-between rounded-2xl border border-ink/10 bg-white/60 px-4 py-3 text-[11px] text-ink/45">
        <span>تسليم الصندوق لا يُنشئ إيراداً أو مصروفاً — الفروقات تُحفظ في سجل الوردية فقط.</span>
        <Link href="/cashier/finance/cash" className="font-semibold text-sumac hover:underline">
          إدارة الصندوق ←
        </Link>
      </div>
    </div>
  );
}
