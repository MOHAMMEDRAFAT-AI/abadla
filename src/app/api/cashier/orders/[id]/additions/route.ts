import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { confirmOrderAdditions } from "@/modules/billing/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_CONFIRM);
    const { id } = await params;
    const result = await confirmOrderAdditions(user.branchId, id, user);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
