import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { refundOrder } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    orderId: z.string().trim().min(1).max(80).optional(),
    orderNumber: z.number().int().positive().optional(),
    reason: z.string().trim().max(500).optional()
  })
  .refine((value) => value.orderId || value.orderNumber, {
    message: "أدخل رقم الطلب أو معرّفه"
  });

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_REFUND);
    const body = schema.parse(await readJson(request));
    if (!user.permissions.includes(PERMISSIONS.FINANCE_REFUND)) {
      throw new AppError("لا تملك صلاحية الاسترجاع", 403, "FORBIDDEN");
    }
    const result = await refundOrder(user.branchId, user, body);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
