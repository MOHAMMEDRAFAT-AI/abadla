import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok } from "@/lib/http";
import { getDailySummary } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const url = new URL(request.url);
    const date = url.searchParams.get("date") ?? undefined;
    const summary = await getDailySummary(user.branchId, date);
    return ok(summary);
  } catch (error) {
    return handleError(error);
  }
}
