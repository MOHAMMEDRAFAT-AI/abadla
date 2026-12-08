import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import { recordCashMovement } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const schema = z.object({
  type: z.enum(["CASH_DEPOSIT", "CASH_WITHDRAWAL"]),
  amountMinor: z.number().int().positive(),
  note: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional()
});

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_CASH);
    const body = schema.parse(await readJson(request));
    const result = await recordCashMovement(user.branchId, user, body);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
