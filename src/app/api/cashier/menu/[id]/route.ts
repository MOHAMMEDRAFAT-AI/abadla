import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { updateMenuItem } from "@/modules/catalog/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    isAvailable: z.boolean().optional(),
    isActive: z.boolean().optional(),
    priceMinor: z.number().int().min(0).max(100000).optional(),
    name: z.string().min(2).max(80).optional(),
    description: z.string().max(300).nullable().optional(),
    imageUrl: z.string().max(500).nullable().optional(),
    categoryId: z.string().min(1).optional()
  })
  .refine(
    (value) =>
      value.isAvailable !== undefined ||
      value.isActive !== undefined ||
      value.priceMinor !== undefined ||
      value.name !== undefined ||
      value.description !== undefined ||
      value.imageUrl !== undefined ||
      value.categoryId !== undefined,
    { message: "لا توجد تغييرات" }
  );

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission(PERMISSIONS.CATALOG_MANAGE);
    const { id } = await params;
    const body = schema.parse(await readJson(request));

    const item = await updateMenuItem(user.branchId, id, body);

    return ok({
      id: item.id,
      name: item.name,
      description: item.description,
      isAvailable: item.isAvailable,
      isActive: item.isActive,
      priceMinor: item.basePriceMinor,
      imageUrl: item.imageUrl,
      categoryId: item.categoryId
    });
  } catch (error) {
    return handleError(error);
  }
}
