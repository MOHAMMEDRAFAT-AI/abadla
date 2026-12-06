import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getQueue } from "@/modules/billing/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_READ);
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const allowed = ["PENDING_CONFIRMATION", "CONFIRMED", "DELIVERED", "PAID"];
    const orders = await getQueue(user.branchId, status && allowed.includes(status) ? status : undefined);
    return ok(orders);
  } catch (error) {
    return handleError(error);
  }
}
