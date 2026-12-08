import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  EXPENSE_GROUP,
  FINANCIAL_TX,
  FINANCIAL_TX_LABEL,
  addDaysToDateKey,
  businessDayRange,
  computeDifference,
  computeExpectedCash,
  computeNetResult,
  monthBusinessRange,
  percentChange,
  toBusinessDate,
  validateSplitPayments
} from "../src/lib/finance.ts";

// ───────────────────────────── يوم العمل المالي ─────────────────────────────

test("business day starts at 04:00 Asia/Gaza, not midnight", () => {
  // 01:30 UTC = 03:30 محلياً → يعود لليوم السابق
  assert.equal(
    toBusinessDate(new Date("2026-12-08T01:30:00.000Z"), 4, "Asia/Gaza"),
    "2026-12-07"
  );
  // 02:30 UTC = 04:30 محلياً → نفس اليوم
  assert.equal(
    toBusinessDate(new Date("2026-12-08T02:30:00.000Z"), 4, "Asia/Gaza"),
    "2026-12-08"
  );
});

test("business day range is anchored to the configured start hour", () => {
  const range = businessDayRange("2026-12-08", 4, "Asia/Gaza");
  assert.equal(range.start.toISOString(), "2026-12-08T02:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-09T02:00:00.000Z");
});

test("business day start hour is configurable", () => {
  assert.equal(
    toBusinessDate(new Date("2026-12-08T05:30:00.000Z"), 8, "Asia/Gaza"),
    "2026-12-07"
  );
  assert.equal(
    toBusinessDate(new Date("2026-12-08T06:30:00.000Z"), 8, "Asia/Gaza"),
    "2026-12-08"
  );
});

test("date key arithmetic crosses month and year boundaries", () => {
  assert.equal(addDaysToDateKey("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysToDateKey("2026-03-01", -1), "2026-02-28");
  assert.equal(addDaysToDateKey("2024-02-28", 1), "2024-02-29");
});

test("month range respects leap years", () => {
  assert.deepEqual(monthBusinessRange("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(monthBusinessRange("2024-02"), { from: "2024-02-01", to: "2024-02-29" });
  assert.deepEqual(monthBusinessRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
});

// ───────────────────────────── الصندوق والرصيد المتوقع ─────────────────────────────

test("expected cash = opening + cash deltas", () => {
  assert.equal(computeExpectedCash(20000, [5000, -1500, 0, 1200]), 24700);
  assert.equal(computeExpectedCash(0, []), 0);
  // لا رصيد افتتاحي للبنوك: الحركات الإلكترونية أثرها النقدي صفر
  assert.equal(computeExpectedCash(10000, [0, 0]), 10000);
});

test("difference is null when no counted amount is entered", () => {
  assert.equal(computeDifference(null, 10000), null);
  assert.equal(computeDifference(undefined, 10000), null);
  assert.equal(computeDifference(10000, 10000), 0);
  assert.equal(computeDifference(9500, 10000), -500);
  assert.equal(computeDifference(10500, 10000), 500);
});

// ───────────────────────────── الدفع المقسّم ─────────────────────────────

test("split payments must total the invoice exactly", () => {
  const ok = validateSplitPayments(
    [
      { method: "CASH", amountMinor: 5000 },
      { method: "PALESTINE_BANK", amountMinor: 2500 }
    ],
    7500
  );
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.totalMinor, 7500);

  assert.equal(
    validateSplitPayments([{ method: "CASH", amountMinor: 5000 }], 7500).ok,
    false
  );
  assert.equal(
    validateSplitPayments(
      [
        { method: "CASH", amountMinor: 5000 },
        { method: "JAWWAL_PAY", amountMinor: 3000 }
      ],
      7500
    ).ok,
    false
  );
});

test("split payments reject empty, zero, negative, fractional, and duplicate lines", () => {
  assert.equal(validateSplitPayments([], 1000).ok, false);
  assert.equal(validateSplitPayments([{ method: "CASH", amountMinor: 0 }], 1000).ok, false);
  assert.equal(validateSplitPayments([{ method: "CASH", amountMinor: -100 }], 1000).ok, false);
  assert.equal(validateSplitPayments([{ method: "CASH", amountMinor: 12.5 }], 1000).ok, false);
  assert.equal(
    validateSplitPayments(
      [
        { method: "CASH", amountMinor: 500 },
        { method: "CASH", amountMinor: 500 }
      ],
      1000
    ).ok,
    false
  );
  assert.equal(validateSplitPayments([{ method: "CASH", amountMinor: 1000 }], 1000).ok, true);
});

test("split payments reject invalid invoice totals", () => {
  assert.equal(validateSplitPayments([{ method: "CASH", amountMinor: 1000 }], -1).ok, false);
  assert.equal(validateSplitPayments([{ method: "CASH", amountMinor: 1000 }], 1000.5).ok, false);
});

// ───────────────────────────── النتيجة والتقارير ─────────────────────────────

test("net result = sales − refunds − expenses", () => {
  assert.equal(computeNetResult({ salesMinor: 10000, refundsMinor: 1000, expensesMinor: 3000 }), 6000);
  assert.equal(computeNetResult({ salesMinor: 1000, refundsMinor: 2000, expensesMinor: 0 }), -1000);
});

test("percent change is safe around zero", () => {
  assert.equal(percentChange(120, 100), 20);
  assert.equal(percentChange(80, 100), -20);
  assert.equal(percentChange(0, 0), 0);
  assert.equal(percentChange(100, 0), null);
  assert.equal(percentChange(0, 100), -100);
});

// ───────────────────────────── الوسائل والتصنيفات ─────────────────────────────

test("default payment methods include cash and the three electronic providers", () => {
  const keys = DEFAULT_PAYMENT_METHODS.map((method) => method.key);
  for (const key of ["CASH", "PALESTINE_BANK", "JAWWAL_PAY", "PALPAY"]) {
    assert.ok(keys.includes(key), `missing method ${key}`);
  }
  // وسيلة واحدة فقط تُعدّ نقدية — البنوك والمحافظ إلكترونية
  assert.equal(DEFAULT_PAYMENT_METHODS.filter((method) => method.isCash).length, 1);
  assert.equal(DEFAULT_PAYMENT_METHODS.find((method) => method.key === "CASH")?.isCash, true);
  for (const key of ["PALESTINE_BANK", "JAWWAL_PAY", "PALPAY"]) {
    assert.equal(DEFAULT_PAYMENT_METHODS.find((method) => method.key === key)?.isCash, false);
  }
});

test("default expense categories cover food, operational, and admin groups", () => {
  const groups = new Set(DEFAULT_EXPENSE_CATEGORIES.map((category) => category.group));
  assert.ok(groups.has(EXPENSE_GROUP.FOOD));
  assert.ok(groups.has(EXPENSE_GROUP.OPERATIONAL));
  assert.ok(groups.has(EXPENSE_GROUP.ADMIN));
  // كل تصنيف له مفتاح فريد
  const keys = DEFAULT_EXPENSE_CATEGORIES.map((category) => category.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("financial transaction labels are stable for the ledger UI", () => {
  for (const type of Object.values(FINANCIAL_TX)) {
    assert.ok(FINANCIAL_TX_LABEL[type], `missing label for ${type}`);
  }
});
