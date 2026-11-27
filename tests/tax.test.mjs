import test from "node:test";
import assert from "node:assert/strict";
import { calculateTaxPaisa, financialYearAt, splitTaxPaisa } from "../src/domain/sales/tax.ts";

test("benchmark local tax rounds to the specified 5 percent", () => {
  assert.equal(calculateTaxPaisa(750000n, "5.00"), 37500n);
  assert.deepEqual(splitTaxPaisa(37500n, true), { cgstPaisa: 18750n, sgstPaisa: 18750n, igstPaisa: 0n });
});

test("interstate tax uses IGST and local split preserves odd paisa", () => {
  assert.deepEqual(splitTaxPaisa(1n, false), { cgstPaisa: 0n, sgstPaisa: 0n, igstPaisa: 1n });
  assert.deepEqual(splitTaxPaisa(5n, true), { cgstPaisa: 2n, sgstPaisa: 3n, igstPaisa: 0n });
});

test("financial year follows Indian local time around the April boundary", () => {
  assert.equal(financialYearAt(new Date("2026-04-01T00:00:00+05:30")), "2026-27");
  assert.equal(financialYearAt(new Date("2026-03-31T23:59:00+05:30")), "2025-26");
});
