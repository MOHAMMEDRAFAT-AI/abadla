import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { createMenuItem } from "@/modules/catalog/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  categoryId: z.string().min(1),
  name: z.string().min(2, "اسم الصنف قصير جداً").max(80),
  description: z.string().max(300).nullable().optional(),
  priceMinor: z.number().int().min(0).max(100000),
  imageUrl: z.string().max(500).nullable().optional(),
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional()
});

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.CATALOG_MANAGE);
    const body = schema.parse(await readJson(request));
    const item = await createMenuItem(user.branchId, body);
    return ok(
      {
        id: item.id,
        name: item.name,
        description: item.description,
        priceMinor: item.basePriceMinor,
        isAvailable: item.isAvailable,
        isActive: item.isActive,
        categoryId: item.categoryId,
        imageUrl: item.imageUrl
      },
      { status: 201 }
    );
  } catch (error) {
    return handleError(error);
  }
}
