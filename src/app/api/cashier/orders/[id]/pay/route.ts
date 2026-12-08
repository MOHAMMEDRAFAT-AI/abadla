import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { markOrderPaid } from "@/modules/billing/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  method: z.enum(["CASH", "CARD"]).default("CASH"),
  discountMinor: z.number().int().min(0).optional()
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_CONFIRM);
    const { id } = await params;
    let method: "CASH" | "CARD" = "CASH";
    let discountMinor: number | undefined;
    try {
      const raw = await request.text();
      if (raw.trim()) {
        const body = schema.parse(JSON.parse(raw));
        method = body.method;
        discountMinor = body.discountMinor;
      }
    } catch {
      method = "CASH";
    }
    const result = await markOrderPaid(user.branchId, id, user, method, { discountMinor });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
