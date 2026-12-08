import test from "node:test";
import assert from "node:assert/strict";
import {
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
