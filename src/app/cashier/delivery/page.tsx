import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDeliveryQueue } from "@/modules/billing/service";
import { DeliveryBoard } from "@/components/cashier/DeliveryBoard";

export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  const orders = await getDeliveryQueue(user.branchId);
  return <DeliveryBoard initialOrders={orders} />;
}
