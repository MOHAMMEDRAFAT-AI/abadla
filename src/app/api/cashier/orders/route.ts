import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { getQueue } from "@/modules/billing/service";
import { createCashierOrder } from "@/modules/ordering/service";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const itemSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  optionIds: z.array(z.string()).max(20).default([]),
  note: z.string().max(200).optional()
});

const createSchema = z
  .object({
    channel: z.enum(["DINE_IN", "DELIVERY"]).default("DINE_IN"),
    tableId: z.string().optional(),
    deliveryName: z.string().max(120).optional(),
    deliveryPhone: z.string().max(40).optional(),
    deliveryAddress: z.string().max(300).optional(),
    note: z.string().max(500).optional(),
    discountMinor: z.number().int().min(0).optional(),
    confirm: z.boolean().default(false),
    idempotencyKey: z.string().min(8).max(120).optional(),
    items: z.array(itemSchema).min(1, "السلة فارغة").max(60)
  })
  .superRefine((data, ctx) => {
    if (data.channel === "DINE_IN" && !data.tableId?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "اختر طاولة للطلب",
        path: ["tableId"]
      });
    }
    if (data.channel === "DELIVERY") {
      if (!data.deliveryName || data.deliveryName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "اسم المستلم مطلوب",
          path: ["deliveryName"]
        });
      }
      if (!data.deliveryPhone || data.deliveryPhone.trim().length < 6) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "رقم الجوال مطلوب",
          path: ["deliveryPhone"]
        });
      }
      if (!data.deliveryAddress || data.deliveryAddress.trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "عنوان التوصيل مطلوب",
          path: ["deliveryAddress"]
        });
      }
    }
  });

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_READ);
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const allowed = ["PENDING_CONFIRMATION", "CONFIRMED", "DELIVERED", "PAID"];
    const orders = await getQueue(user.branchId, status && allowed.includes(status) ? status : undefined);
    return ok(orders);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.ORDER_CONFIRM);
    const body = createSchema.parse(await readJson(request));
    const created = await createCashierOrder(user.branchId, user, {
      channel: body.channel,
      tableId: body.tableId,
      deliveryName: body.deliveryName,
      deliveryPhone: body.deliveryPhone,
      deliveryAddress: body.deliveryAddress,
      note: body.note,
      discountMinor: body.discountMinor,
      confirm: body.confirm,
      idempotencyKey: body.idempotencyKey,
      items: body.items
    });
    return ok(created, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
