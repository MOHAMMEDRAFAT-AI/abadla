import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getCashierTablesBoard } from "@/modules/tables/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_READ);
    const board = await getCashierTablesBoard(user.branchId);
    return ok(board);
  } catch (error) {
    return handleError(error);
  }
}
