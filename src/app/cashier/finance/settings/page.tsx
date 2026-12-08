import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import {
  listExpenseCategories,
  listPaymentMethods
} from "@/modules/finance/service";
import { getFinanceSettings } from "@/modules/finance/settings";
import { FinancePageHeader } from "@/components/finance/ui";
import { SettingsManager } from "@/components/finance/SettingsManager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "إعدادات الإدارة المالية",
  robots: { index: false, follow: false }
};

export default async function FinanceSettingsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!user.permissions.includes(PERMISSIONS.FINANCE_MANAGE)) redirect("/cashier/finance");

  const [methods, categories, settings] = await Promise.all([
    listPaymentMethods(user.branchId, true),
    listExpenseCategories(user.branchId, true),
    getFinanceSettings(user.branchId)
  ]);

  return (
    <div>
      <FinancePageHeader
        title="إعدادات الإدارة المالية"
        subtitle="وسائل الدفع وتصنيفات المصروفات ويوم العمل المالي — كل تغيير يُسجَّل في سجل التدقيق."
      />
      <SettingsManager methods={methods} categories={categories} settings={settings} />
    </div>
  );
}
