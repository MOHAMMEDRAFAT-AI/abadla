import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import { createExpense, listExpenses } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const schema = z.object({
  description: z.string().trim().min(2).max(300),
  categoryId: z.string().trim().min(1).max(80),
  amountMinor: z.number().int().positive(),
  expenseDate: z.string().trim().max(40).optional(),
  vendor: z.string().trim().max(160).nullable().optional(),
  paymentMethodKey: z.string().trim().min(1).max(40).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  receiptUploadId: z.string().trim().min(1).max(80).nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(120).nullable().optional()
});

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const url = new URL(request.url);
    const result = await listExpenses(user.branchId, {
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      categoryId: url.searchParams.get("categoryId") ?? undefined,
      paymentMethodKey: url.searchParams.get("paymentMethodKey") ?? undefined,
      actorUserId: url.searchParams.get("actorUserId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      limit: url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : undefined,
      offset: url.searchParams.get("offset") ? Number(url.searchParams.get("offset")) : undefined
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_EXPENSE);
    const body = schema.parse(await readJson(request));
    const expense = await createExpense(user.branchId, user, body);
    return ok(expense);
  } catch (error) {
    return handleError(error);
  }
}
