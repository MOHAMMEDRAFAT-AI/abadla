import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getCashierOrder } from "@/modules/billing/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_READ);
    const { id } = await params;
    const order = await getCashierOrder(user.branchId, id);
    return ok(order);
  } catch (error) {
    return handleError(error);
  }
}
