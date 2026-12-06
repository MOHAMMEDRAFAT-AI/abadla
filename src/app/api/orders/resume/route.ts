import { z } from "zod";
import { getDefaultBranch } from "@/lib/branch";
import { resumeTableOrder } from "@/modules/ordering/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  tableNumber: z.coerce.number().int().min(1, "أدخل رقم الطاولة"),
  pin: z.string().trim().regex(/^\d{4}$/, "رمز الطاولة يجب أن يكون 4 أرقام")
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await readJson(request));
    const branch = await getDefaultBranch();
    const result = await resumeTableOrder(branch.id, body.tableNumber, body.pin);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
