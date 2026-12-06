import { z } from "zod";
import { getDefaultBranch } from "@/lib/branch";
import { resumeDeliveryOrder } from "@/modules/ordering/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  pin: z.string().trim().regex(/^\d{4}$/, "رمز التوصيل يجب أن يكون 4 أرقام")
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await readJson(request));
    const branch = await getDefaultBranch();
    const result = await resumeDeliveryOrder(branch.id, body.pin);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
