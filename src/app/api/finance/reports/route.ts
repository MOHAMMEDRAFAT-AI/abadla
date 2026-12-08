import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok } from "@/lib/http";
import { getMonthlyReport } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const url = new URL(request.url);
    const report = await getMonthlyReport(user.branchId, {
      month: url.searchParams.get("month") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      compareFrom: url.searchParams.get("compareFrom") ?? undefined,
      compareTo: url.searchParams.get("compareTo") ?? undefined
    });
    return ok(report);
  } catch (error) {
    return handleError(error);
  }
}
