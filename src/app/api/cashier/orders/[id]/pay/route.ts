import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { markOrderPaid } from "@/modules/billing/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

const paymentSchema = z.object({
  method: z.string().trim().min(1).max(40),
  amountMinor: z.number().int().positive()
});

const schema = z.object({
  method: z.enum(["CASH", "CARD"]).optional(),
  payments: z.array(paymentSchema).min(1).max(10).optional(),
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
    let payments: { methodKey: string; amountMinor: number }[] | undefined;

    try {
      const raw = await request.text();
      if (raw.trim()) {
        const body = schema.parse(JSON.parse(raw));
        method = body.method ?? "CASH";
        discountMinor = body.discountMinor;
        payments = body.payments?.map((payment) => ({
          methodKey: payment.method,
          amountMinor: payment.amountMinor
        }));
      }
    } catch {
      method = "CASH";
    }

    const result = await markOrderPaid(user.branchId, id, user, method, {
      discountMinor,
      payments
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
