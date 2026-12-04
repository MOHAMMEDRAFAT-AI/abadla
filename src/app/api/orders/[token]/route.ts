import { getPublicOrder } from "@/modules/ordering/service";
import { handleError, fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const order = await getPublicOrder(token);
    if (!order) return fail("الطلب غير موجود", 404, "NOT_FOUND");
    return ok(order);
  } catch (error) {
    return handleError(error);
  }
}
