import test from "node:test";
import assert from "node:assert/strict";
import {
  assessTableIntervention,
  deriveTableStatus,
  finalTotalMinor,
  isDiscountValid,
  TABLE_STATUS_LABEL
} from "../src/lib/tables.ts";

test("table without an open order is available", () => {
  assert.equal(deriveTableStatus({ orderStatus: null }), "AVAILABLE");
});

test("pending confirmation occupies the table", () => {
  assert.equal(deriveTableStatus({ orderStatus: "PENDING_CONFIRMATION" }), "OCCUPIED");
});

test("confirmed and delivered unpaid orders await payment", () => {
  assert.equal(deriveTableStatus({ orderStatus: "CONFIRMED" }), "AWAITING_PAYMENT");
  assert.equal(deriveTableStatus({ orderStatus: "DELIVERED" }), "AWAITING_PAYMENT");
});

test("paid or locked invoices release the table", () => {
  assert.equal(deriveTableStatus({ orderStatus: "PAID" }), "AVAILABLE");
  assert.equal(
    deriveTableStatus({ orderStatus: "CONFIRMED", invoiceLocked: true }),
    "AVAILABLE"
  );
});

test("final total never goes below zero", () => {
  assert.equal(finalTotalMinor(5000, 1250), 3750);
  assert.equal(finalTotalMinor(5000, 0), 5000);
  assert.equal(finalTotalMinor(5000, 9999), 0);
  assert.equal(finalTotalMinor(5000, -100), 5000);
});

test("discount validation rejects negative, fractional, and oversized values", () => {
  assert.equal(isDiscountValid(5000, 0), true);
  assert.equal(isDiscountValid(5000, 5000), true);
  assert.equal(isDiscountValid(5000, -1), false);
  assert.equal(isDiscountValid(5000, 5001), false);
  assert.equal(isDiscountValid(5000, 12.5), false);
});

test("table status labels stay stable for the cashier UI", () => {
  assert.equal(TABLE_STATUS_LABEL.AVAILABLE, "متاحة");
  assert.equal(TABLE_STATUS_LABEL.OCCUPIED, "مشغولة");
  assert.equal(TABLE_STATUS_LABEL.AWAITING_PAYMENT, "بانتظار الدفع");
});

const at = (minutes) => new Date(Date.UTC(2026, 11, 8, 12, 0, 0) + minutes * 60000);
const now = at(0);
const minutesAgo = (minutes) => at(-minutes);

test("pending order needs attention after 5 minutes without confirmation", () => {
  const early = assessTableIntervention({
    status: "PENDING_CONFIRMATION",
    createdAt: minutesAgo(4),
    now
  });
  assert.deepEqual(early.kinds, []);

  const late = assessTableIntervention({
    status: "PENDING_CONFIRMATION",
    createdAt: minutesAgo(5),
    now
  });
  assert.equal(late.primary, "AWAITING_CONFIRMATION");
  assert.equal(late.minutesSinceActivity, 5);
});

test("confirmed order needs attention after 20 minutes without delivery", () => {
  const result = assessTableIntervention({
    status: "CONFIRMED",
    createdAt: minutesAgo(40),
    confirmedAt: minutesAgo(21),
    now
  });
  assert.deepEqual(result.kinds, ["AWAITING_DELIVERY"]);
  assert.equal(result.minutesSinceActivity, 21);
});

test("unpaid order needs attention after 90 minutes", () => {
  const result = assessTableIntervention({
    status: "DELIVERED",
    createdAt: minutesAgo(120),
    confirmedAt: minutesAgo(110),
    deliveredAt: minutesAgo(95),
    now
  });
  assert.equal(result.primary, "AWAITING_PAYMENT");
});

test("clock resets on the latest interaction with the order", () => {
  const result = assessTableIntervention({
    status: "CONFIRMED",
    createdAt: minutesAgo(60),
    confirmedAt: minutesAgo(50),
    orderUpdatedAt: minutesAgo(3),
    now
  });
  assert.deepEqual(result.kinds, []);
  assert.equal(result.minutesSinceActivity, 3);
});

test("customer additions need confirmation after 5 minutes", () => {
  const result = assessTableIntervention({
    status: "CONFIRMED",
    createdAt: minutesAgo(30),
    confirmedAt: minutesAgo(25),
    pendingAdditionCount: 2,
    pendingAdditionAt: minutesAgo(6),
    orderUpdatedAt: minutesAgo(6),
    now
  });
  assert.equal(result.primary, "ADDITIONS_PENDING");
  assert.equal(result.minutesByKind.ADDITIONS_PENDING, 6);
});
