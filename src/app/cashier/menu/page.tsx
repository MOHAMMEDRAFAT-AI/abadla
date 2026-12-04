import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getCatalogForCashier } from "@/modules/catalog/service";
import { MenuManager } from "@/components/cashier/MenuManager";

export const dynamic = "force-dynamic";

export default async function CashierMenuPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!user.permissions.includes(PERMISSIONS.CATALOG_MANAGE)) redirect("/cashier");

  const categories = await getCatalogForCashier(user.branchId);
  const items = categories.flatMap((category) =>
    category.menuItems.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      imageUrl: item.imageUrl,
      priceMinor: item.basePriceMinor,
      isAvailable: item.isAvailable,
      isActive: item.isActive,
      categoryId: category.id,
      categoryName: category.name,
      optionsCount: item.optionGroups.length
    }))
  );

  return (
    <MenuManager
      items={items}
      categories={categories.map((category) => ({ id: category.id, name: category.name }))}
    />
  );
}
