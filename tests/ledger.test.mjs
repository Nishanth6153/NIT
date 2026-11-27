import test from "node:test";
import assert from "node:assert/strict";
import { calculateBalance, decimalToScaledInteger, validateMovement } from "../src/domain/inventory/ledger.ts";

test("decimal quantities are converted without floating point", () => {
  assert.equal(decimalToScaledInteger("10.5", 3), 10500n);
  assert.equal(decimalToScaledInteger("-0.25", 2), -25n);
  assert.throws(() => decimalToScaledInteger("1.0001", 3));
});

test("ledger balances sum signed movements exactly", () => {
  const rows = [{ quantityDeltaBase: "100.125" }, { quantityDeltaBase: "-10.5" }];
  assert.equal(calculateBalance(rows, 3), 89625n);
});

test("purchase and production movement directions are validated", () => {
  const base = { inventoryItemId: "flour", actorId: "admin", occurredAt: new Date(), source: { kind: "PURCHASE_RECEIPT", purchaseLineId: "line-1" } };
  assert.throws(() => validateMovement({ ...base, quantityDeltaBase: "-1" }));
  assert.doesNotThrow(() => validateMovement({ ...base, quantityDeltaBase: "1" }));
});
