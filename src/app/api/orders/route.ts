import { z } from "zod";
import { getDefaultBranch } from "@/lib/branch";
import { createOrder } from "@/modules/ordering/service";
import { validateTablePin } from "@/lib/table-pin";
import { handleError, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    channel: z.enum(["DINE_IN", "DELIVERY"]).default("DINE_IN"),
    tableId: z.string().optional(),
    tablePin: z.string().optional(),
    deliveryName: z.string().max(120).optional(),
    deliveryPhone: z.string().max(40).optional(),
    deliveryAddress: z.string().max(300).optional(),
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
  })
  .superRefine((data, ctx) => {
    if (data.channel === "DINE_IN") {
      if (!data.tableId?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "رقم الطاولة مطلوب",
          path: ["tableId"]
        });
      }
      const pinCheck = validateTablePin(data.tablePin ?? "");
      if (!pinCheck.ok) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: pinCheck.error,
          path: ["tablePin"]
        });
      }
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

export async function POST(request: Request) {
  try {
    const body = schema.parse(await readJson(request));
    const branch = await getDefaultBranch();
    const origin = new URL(request.url).origin;
    const created = await createOrder(
      branch.id,
      {
        channel: body.channel,
        tableId: body.tableId,
        tablePin: body.tablePin,
        deliveryName: body.deliveryName,
        deliveryPhone: body.deliveryPhone,
        deliveryAddress: body.deliveryAddress,
        note: body.note,
        items: body.items,
        origin
      },
      body.idempotencyKey
    );
    return ok(created, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
