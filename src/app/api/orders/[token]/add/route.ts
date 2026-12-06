import { z } from "zod";
import { addOrderItems } from "@/modules/ordering/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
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
    .max(40)
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const body = schema.parse(await readJson(request));
    const result = await addOrderItems(token, body);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
