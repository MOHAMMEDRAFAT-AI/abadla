import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { createCategory } from "@/modules/catalog/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().min(2, "اسم القسم قصير جداً").max(60),
  description: z.string().max(300).nullable().optional()
});

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.CATALOG_MANAGE);
    const body = schema.parse(await readJson(request));
    const category = await createCategory(user.branchId, body);
    return ok(
      { id: category.id, name: category.name, description: category.description },
      { status: 201 }
    );
  } catch (error) {
    return handleError(error);
  }
}
