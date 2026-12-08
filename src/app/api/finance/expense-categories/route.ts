import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import {
  createExpenseCategory,
  listExpenseCategories
} from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  key: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(80),
  group: z.enum(["FOOD", "OPERATIONAL", "ADMIN"]).optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  parentId: z.string().trim().min(1).max(80).nullable().optional()
});

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const url = new URL(request.url);
    const includeInactive = url.searchParams.get("all") === "1";
    const categories = await listExpenseCategories(user.branchId, includeInactive);
    return ok(categories);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_MANAGE);
    const body = createSchema.parse(await readJson(request));
    const category = await createExpenseCategory(user.branchId, user, body);
    return ok(category);
  } catch (error) {
    return handleError(error);
  }
}
