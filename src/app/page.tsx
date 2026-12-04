import type { Metadata } from "next";
import { getDefaultBranch } from "@/lib/branch";
import { getMenu, getTables } from "@/modules/catalog/service";
import { CustomerMenu } from "@/components/customer/CustomerMenu";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "اطلب من طاولتك",
  description: "قائمة شاورما العبادلة — اطلب من طاولتك وتابع طلبك لحظة بلحظة."
};

export default async function HomePage() {
  const branch = await getDefaultBranch();
  const [categories, tables] = await Promise.all([
    getMenu(branch.id),
    getTables(branch.id)
  ]);

  return (
    <CustomerMenu
      categories={categories}
      tables={tables}
      branch={{ name: branch.name, address: branch.address, phone: branch.phone }}
    />
  );
}
