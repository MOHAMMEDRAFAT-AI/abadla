import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { handleError, ok, readJson } from "@/lib/http";
import {
  closeShift,
  handoverShift,
  listShifts,
  openRegister,
  openShift
} from "@/modules/finance/service";

export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    openingBalanceMinor: z.number().int().min(0),
    name: z.string().trim().max(80).optional()
  }),
  z.object({
    action: z.literal("open"),
    countedOpeningMinor: z.number().int().min(0).nullable().optional(),
    receivedFromUserId: z.string().trim().min(1).max(80).nullable().optional(),
    note: z.string().trim().max(500).optional()
  }),
  z.object({
    action: z.literal("handover"),
    countedClosingMinor: z.number().int().min(0).nullable().optional(),
    countedOpeningMinor: z.number().int().min(0).nullable().optional(),
    note: z.string().trim().max(500).optional(),
    openingNote: z.string().trim().max(500).optional()
  }),
  z.object({
    action: z.literal("close"),
    countedClosingMinor: z.number().int().min(0).nullable().optional(),
    note: z.string().trim().max(500).optional()
  })
]);

export async function GET(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_VIEW);
    const url = new URL(request.url);
    const shifts = await listShifts(user.branchId, {
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      employeeUserId: url.searchParams.get("employeeUserId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      limit: url.searchParams.get("limit")
        ? Number(url.searchParams.get("limit"))
        : undefined
    });
    return ok(shifts);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission(PERMISSIONS.FINANCE_CASH);
    const body = schema.parse(await readJson(request));

    if (body.action === "register") {
      const register = await openRegister(user.branchId, user, {
        openingBalanceMinor: body.openingBalanceMinor,
        name: body.name
      });
      return ok(register);
    }
    if (body.action === "open") {
      const shift = await openShift(user.branchId, user, {
        countedOpeningMinor: body.countedOpeningMinor,
        receivedFromUserId: body.receivedFromUserId,
        note: body.note
      });
      return ok(shift);
    }
    if (body.action === "handover") {
      const result = await handoverShift(user.branchId, user, {
        countedClosingMinor: body.countedClosingMinor,
        countedOpeningMinor: body.countedOpeningMinor,
        note: body.note,
        openingNote: body.openingNote
      });
      return ok(result);
    }
    const shift = await closeShift(user.branchId, user, {
      countedClosingMinor: body.countedClosingMinor,
      note: body.note
    });
    return ok(shift);
  } catch (error) {
    return handleError(error);
  }
}
