import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getCashierTables, summarizeTables } from "@/modules/tables/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_READ);
    const tables = await getCashierTables(user.branchId);
    return ok({ tables, summary: summarizeTables(tables) });
  } catch (error) {
    return handleError(error);
  }
}
