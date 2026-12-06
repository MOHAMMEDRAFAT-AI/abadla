import type { Metadata } from "next";
import { getDefaultBranch } from "@/lib/branch";
import { getMenu, getTables } from "@/modules/catalog/service";
import { getPublicOrder } from "@/modules/ordering/service";
import { CustomerMenu } from "@/components/customer/CustomerMenu";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "اطلب من طاولتك",
  description: "قائمة شاورما العبادلة — اطلب من طاولتك وتابع طلبك لحظة بلحظة."
};

export default async function HomePage({
  searchParams
}: {
  searchParams: Promise<{ add?: string }>;
}) {
  const { add } = await searchParams;
  const branch = await getDefaultBranch();
  const [categories, tables] = await Promise.all([
    getMenu(branch.id),
    getTables(branch.id)
  ]);

  let addToOrder: { token: string; orderNumber: number; tableId: string } | null = null;
  if (add) {
    const order = await getPublicOrder(add);
    if (order?.canAddItems && order.tableId) {
      addToOrder = { token: add, orderNumber: order.orderNumber, tableId: order.tableId };
    }
  }

  return (
    <CustomerMenu
      categories={categories}
      tables={tables}
      branch={{ name: branch.name, address: branch.address, phone: branch.phone }}
      addToOrder={addToOrder}
    />
  );
}
