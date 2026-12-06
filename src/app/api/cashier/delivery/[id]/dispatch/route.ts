import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { dispatchDeliveryOrder } from "@/modules/billing/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  driverName: z.string().trim().min(2, "اسم عامل الدليفري مطلوب").max(80)
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_DELIVER);
    const { id } = await params;
    const body = schema.parse(await readJson(request));
    const result = await dispatchDeliveryOrder(user.branchId, id, user, body.driverName);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
