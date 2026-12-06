import { requirePermission } from "@/lib/auth";
import { DELIVERY_STATUS, PERMISSIONS } from "@/lib/constants";
import { getDeliveryQueue } from "@/modules/billing/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_READ);
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const allowed: string[] = [
      DELIVERY_STATUS.PENDING,
      DELIVERY_STATUS.IN_PROGRESS,
      DELIVERY_STATUS.OUT_FOR_DELIVERY,
      DELIVERY_STATUS.COMPLETED
    ];
    const orders = await getDeliveryQueue(
      user.branchId,
      status && allowed.includes(status) ? status : undefined
    );
    return ok(orders);
  } catch (error) {
    return handleError(error);
  }
}
