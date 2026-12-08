import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import { updateExpenseCategory } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  group: z.enum(["FOOD", "OPERATIONAL", "ADMIN"]).optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional()
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_MANAGE);
    const { id } = await params;
    const body = schema.parse(await readJson(request));
    const category = await updateExpenseCategory(user.branchId, id, user, body);
    return ok(category);
  } catch (error) {
    return handleError(error);
  }
}
