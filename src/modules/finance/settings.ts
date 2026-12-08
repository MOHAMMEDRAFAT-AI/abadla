import "server-only";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { AppError } from "@/lib/http";
import { DEFAULT_BUSINESS_DAY_START_HOUR, FINANCE_TIME_ZONE } from "@/lib/finance";

export type FinanceSettings = {
  businessDayStartHour: number;
  timeZone: string;
  expenseAutoApprove: boolean;
};

const DEFAULTS: FinanceSettings = {
  businessDayStartHour: DEFAULT_BUSINESS_DAY_START_HOUR,
  timeZone: FINANCE_TIME_ZONE,
  expenseAutoApprove: true
};

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export async function getFinanceSettings(branchId: string): Promise<FinanceSettings> {
  const rows = await db.appSetting.findMany({
    where: {
      branchId,
      key: {
        in: [
          "finance.businessDayStartHour",
          "finance.timeZone",
          "finance.expenseAutoApprove"
        ]
      }
    }
  });

  const map = new Map(rows.map((row) => [row.key, parseJson(row.valueJson)]));
  const rawHour = Number(map.get("finance.businessDayStartHour"));
  const startHour =
    Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23
      ? rawHour
      : DEFAULTS.businessDayStartHour;
  const timeZone =
    typeof map.get("finance.timeZone") === "string" && map.get("finance.timeZone")
      ? String(map.get("finance.timeZone"))
      : DEFAULTS.timeZone;
  const autoApproveRaw = map.get("finance.expenseAutoApprove");
  const expenseAutoApprove =
    typeof autoApproveRaw === "boolean" ? autoApproveRaw : DEFAULTS.expenseAutoApprove;

  return { businessDayStartHour: startHour, timeZone, expenseAutoApprove };
}

const SETTING_KEYS = {
  businessDayStartHour: "finance.businessDayStartHour",
  timeZone: "finance.timeZone",
  expenseAutoApprove: "finance.expenseAutoApprove"
} as const;

/** يحفظ إعدادات الإدارة المالية لكل فرع، مع تسجيل التغيير في سجل التدقيق. */
export async function updateFinanceSettings(
  branchId: string,
  actor: SessionUser,
  input: Partial<FinanceSettings>
): Promise<FinanceSettings> {
  const before = await getFinanceSettings(branchId);
  const entries: { key: string; value: unknown }[] = [];

  if (input.businessDayStartHour !== undefined) {
    const hour = Number(input.businessDayStartHour);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
      throw new AppError("ساعة بداية يوم العمل يجب أن تكون بين 0 و23", 422, "BAD_HOUR");
    }
    entries.push({ key: SETTING_KEYS.businessDayStartHour, value: hour });
  }
  if (input.timeZone !== undefined) {
    const timeZone = input.timeZone.trim();
    try {
      new Intl.DateTimeFormat("en-CA", { timeZone });
    } catch {
      throw new AppError("المنطقة الزمنية غير صالحة", 422, "BAD_TIME_ZONE");
    }
    entries.push({ key: SETTING_KEYS.timeZone, value: timeZone });
  }
  if (input.expenseAutoApprove !== undefined) {
    entries.push({ key: SETTING_KEYS.expenseAutoApprove, value: Boolean(input.expenseAutoApprove) });
  }

  if (entries.length === 0) return before;

  await db.$transaction(async (tx) => {
    for (const entry of entries) {
      await tx.appSetting.upsert({
        where: { key_branchId: { key: entry.key, branchId } },
        create: { key: entry.key, branchId, valueJson: JSON.stringify(entry.value) },
        update: { valueJson: JSON.stringify(entry.value) }
      });
    }
    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        entityType: "FinanceSettings",
        entityId: branchId,
        action: "FINANCE_SETTINGS_UPDATED",
        beforeJson: JSON.stringify(before),
        afterJson: JSON.stringify({ ...before, ...input })
      }
    });
  });

  return getFinanceSettings(branchId);
}
