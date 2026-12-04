import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getDashboardStats } from "@/modules/billing/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_READ);
    const stats = await getDashboardStats(user.branchId);
    return ok(stats);
  } catch (error) {
    return handleError(error);
  }
}
