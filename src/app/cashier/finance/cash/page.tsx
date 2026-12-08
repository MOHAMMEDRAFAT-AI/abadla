import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getFinanceSnapshot } from "@/modules/finance/service";
import { formatBusinessDate } from "@/lib/finance";
import { FinancePageHeader } from "@/components/finance/ui";
import { CashDesk } from "@/components/finance/CashDesk";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "الصندوق المركزي",
  robots: { index: false, follow: false }
};

export default async function FinanceCashPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  const snapshot = await getFinanceSnapshot(user.branchId);

  return (
    <div>
      <FinancePageHeader
        title="الصندوق المركزي"
        subtitle={`${formatBusinessDate(snapshot.businessDate)} — صندوق نقدي واحد لكل فرع. استلام وتسليم الموظفين لا يصفّر الرصيد ولا ينشئ إيراداً.`}
      />
      <CashDesk snapshot={snapshot} currentUserId={user.id} />
    </div>
  );
}
