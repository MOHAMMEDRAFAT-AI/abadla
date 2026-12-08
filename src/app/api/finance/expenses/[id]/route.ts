import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import {
  approveExpense,
  cancelExpense,
  rejectExpense,
  updateExpense
} from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const updateSchema = z.object({
  action: z.literal("update").optional(),
  description: z.string().trim().min(2).max(300).optional(),
  categoryId: z.string().trim().min(1).max(80).optional(),
  amountMinor: z.number().int().positive().optional(),
  expenseDate: z.string().trim().max(40).optional(),
  vendor: z.string().trim().max(160).nullable().optional(),
  paymentMethodKey: z.string().trim().min(1).max(40).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  receiptUploadId: z.string().trim().min(1).max(80).nullable().optional()
});

const actionSchema = z.object({
  action: z.enum(["approve", "reject", "cancel"]),
  reason: z.string().trim().max(500).optional()
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_EXPENSE);
    const { id } = await params;
    const raw = await readJson<Record<string, unknown>>(request);

    if (raw.action === "approve" || raw.action === "reject" || raw.action === "cancel") {
      const body = actionSchema.parse(raw);
      if (body.action === "approve" || body.action === "reject") {
        if (!user.permissions.includes(PERMISSIONS.FINANCE_EXPENSE_APPROVE)) {
          throw new AppError("لا تملك صلاحية اعتماد المصروفات", 403, "FORBIDDEN");
        }
      }
      if (body.action === "approve") {
        return ok(await approveExpense(user.branchId, id, user));
      }
      if (body.action === "reject") {
        return ok(await rejectExpense(user.branchId, id, user, body.reason));
      }
      return ok(await cancelExpense(user.branchId, id, user, body.reason));
    }

    const body = updateSchema.parse(raw);
    const expense = await updateExpense(user.branchId, id, user, body);
    return ok(expense);
  } catch (error) {
    return handleError(error);
  }
}
