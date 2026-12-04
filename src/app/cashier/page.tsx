import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getQueue, getDashboardStats } from "@/modules/billing/service";
import { getMenu } from "@/modules/catalog/service";
import { CashierBoard } from "@/components/cashier/CashierBoard";

export const dynamic = "force-dynamic";

export default async function CashierPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  const [orders, stats, menu] = await Promise.all([
    getQueue(user.branchId),
    getDashboardStats(user.branchId),
    getMenu(user.branchId)
  ]);

  return <CashierBoard initialOrders={orders} initialStats={stats} menu={menu} />;
}
