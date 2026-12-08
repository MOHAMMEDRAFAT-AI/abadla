import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getClosingPreview } from "@/modules/finance/service";
import { formatBusinessDate } from "@/lib/finance";
import { FinancePageHeader } from "@/components/finance/ui";
import { ClosingManager } from "@/components/finance/ClosingManager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "إغلاق اليوم المالي",
  robots: { index: false, follow: false }
};

export default async function FinanceClosingPage({
  searchParams
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const { date } = await searchParams;
  const preview = await getClosingPreview(user.branchId, date);

  return (
    <div>
      <FinancePageHeader
        title="إغلاق اليوم المالي"
        subtitle={`${formatBusinessDate(preview.summary.businessDate)} — حماية محاسبية لليوم بالكامل، دون تصفير الصندوق أو تغيير رصيد الافتتاح.`}
        actions={
          <form action="/cashier/finance/closing" className="flex items-end gap-2">
            <label className="block">
              <span className="label mb-1 block">يوم العمل</span>
              <input
                type="date"
                name="date"
                defaultValue={preview.summary.businessDate}
                className="field w-40 py-2 text-xs"
              />
            </label>
            <button type="submit" className="btn-ink btn-sm">
              عرض
            </button>
          </form>
        }
      />

      <ClosingManager
        summary={preview.summary}
        openShift={preview.openShift}
        closing={preview.closing}
        canReopen={user.permissions.includes(PERMISSIONS.FINANCE_ADJUST)}
      />
    </div>
  );
}
