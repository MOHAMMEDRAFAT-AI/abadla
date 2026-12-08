import { z } from "zod";
import { requirePermission, requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import { createPaymentMethod, listPaymentMethods } from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  key: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(80),
  kind: z.enum(["CASH", "ELECTRONIC"]).optional(),
  isCash: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional()
});

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const includeInactive = url.searchParams.get("all") === "1";
    const methods = await listPaymentMethods(user.branchId, includeInactive);
    return ok(methods);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_MANAGE);
    const body = createSchema.parse(await readJson(request));
    const method = await createPaymentMethod(user.branchId, user, body);
    return ok(method);
  } catch (error) {
    return handleError(error);
  }
}
