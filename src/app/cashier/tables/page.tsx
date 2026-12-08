import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getMenu } from "@/modules/catalog/service";
import { getCashierTables, summarizeTables } from "@/modules/tables/service";
import { TablesBoard } from "@/components/cashier/TablesBoard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "الطاولات والكاشير",
  robots: { index: false, follow: false }
};

export default async function TablesPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  const [tables, menu] = await Promise.all([
    getCashierTables(user.branchId),
    getMenu(user.branchId)
  ]);

  return (
    <TablesBoard
      initialTables={tables}
      initialSummary={summarizeTables(tables)}
      menu={menu}
    />
  );
}
