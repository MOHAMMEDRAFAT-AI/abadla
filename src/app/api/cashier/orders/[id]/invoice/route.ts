import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { updateInvoice } from "@/modules/billing/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  note: z.string().max(500).nullable().optional(),
  discountMinor: z.number().int().min(0).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
        optionIds: z.array(z.string()).max(20).default([]),
        note: z.string().max(200).optional(),
        source: z.enum(["CUSTOMER", "CUSTOMER_ADDED", "CASHIER_ADDED"]).optional()
      })
    )
    .min(1, "لا يمكن حفظ فاتورة فارغة")
    .max(60)
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.INVOICE_EDIT);
    const { id } = await params;
    const body = schema.parse(await readJson(request));
    const result = await updateInvoice(user.branchId, id, user, body);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
