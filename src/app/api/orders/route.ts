import { z } from "zod";
import { getDefaultBranch } from "@/lib/branch";
import { createOrder } from "@/modules/ordering/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  tableId: z.string().min(1, "رقم الطاولة مطلوب"),
  note: z.string().max(500).optional(),
  idempotencyKey: z.string().min(8).max(120),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
        optionIds: z.array(z.string()).max(20).default([]),
        note: z.string().max(200).optional()
      })
    )
    .min(1, "السلة فارغة")
    .max(60)
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await readJson(request));
    const branch = await getDefaultBranch();
    const created = await createOrder(
      branch.id,
      { tableId: body.tableId, note: body.note, items: body.items },
      body.idempotencyKey
    );
    return ok(created, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
