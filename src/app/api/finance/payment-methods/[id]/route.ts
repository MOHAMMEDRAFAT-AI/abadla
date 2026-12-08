import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import { updatePaymentMethod } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  kind: z.enum(["CASH", "ELECTRONIC"]).optional(),
  isCash: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional()
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_MANAGE);
    const { id } = await params;
    const body = schema.parse(await readJson(request));
    const method = await updatePaymentMethod(user.branchId, id, user, body);
    return ok(method);
  } catch (error) {
    return handleError(error);
  }
}
