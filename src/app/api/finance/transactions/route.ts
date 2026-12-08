import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok } from "@/lib/http";
import { listTransactions } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const url = new URL(request.url);
    const result = await listTransactions(user.branchId, {
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      type: url.searchParams.get("type") ?? undefined,
      paymentMethodKey: url.searchParams.get("paymentMethodKey") ?? undefined,
      actorUserId: url.searchParams.get("actorUserId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      orderId: url.searchParams.get("orderId") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      limit: url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : undefined,
      offset: url.searchParams.get("offset") ? Number(url.searchParams.get("offset")) : undefined
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
