import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import {
  closeBusinessDay,
  getClosingPreview,
  reopenBusinessDay
} from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("close"),
    businessDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: z.string().trim().max(500).optional()
  }),
  z.object({
    action: z.literal("reopen"),
    businessDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: z.string().trim().max(500).optional()
  })
]);

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const url = new URL(request.url);
    const preview = await getClosingPreview(
      user.branchId,
      url.searchParams.get("date") ?? undefined
    );
    return ok(preview);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_CLOSE);
    const body = schema.parse(await readJson(request));
    if (body.action === "reopen") {
      if (!user.permissions.includes(PERMISSIONS.FINANCE_ADJUST)) {
        throw new AppError("لا تملك صلاحية إعادة فتح يوم مالي مغلق", 403, "FORBIDDEN");
      }
      const closing = await reopenBusinessDay(user.branchId, user, {
        businessDate: body.businessDate,
        note: body.note
      });
      return ok(closing);
    }
    const result = await closeBusinessDay(user.branchId, user, {
      businessDate: body.businessDate,
      note: body.note
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
