import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import { getFinanceSettings, updateFinanceSettings } from "@/modules/finance/settings";

export const dynamic = "force-dynamic";

const schema = z.object({
  businessDayStartHour: z.number().int().min(0).max(23).optional(),
  timeZone: z.string().trim().min(1).max(80).optional(),
  expenseAutoApprove: z.boolean().optional()
});

export async function GET() {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const settings = await getFinanceSettings(user.branchId);
    return ok(settings);
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_MANAGE);
    const body = schema.parse(await readJson(request));
    const settings = await updateFinanceSettings(user.branchId, user, body);
    return ok(settings);
  } catch (error) {
    return handleError(error);
  }
}
