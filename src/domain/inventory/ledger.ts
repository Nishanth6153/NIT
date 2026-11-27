export type StockMovementSource =
  | { kind: "OPENING_BALANCE"; adjustmentLineId: string }
  | { kind: "PURCHASE_RECEIPT"; purchaseLineId: string }
  | { kind: "PRODUCTION_ISSUE"; productionMaterialIssueId: string }
  | { kind: "PRODUCTION_OUTPUT"; productionOutputId: string }
  | { kind: "DISPATCH"; dispatchLineId: string }
  | { kind: "ADJUSTMENT"; adjustmentLineId: string }
  | { kind: "REVERSAL"; reversalOfId: string };

export interface StockMovementInput {
  inventoryItemId: string;
  /** Signed quantity in the inventory item's canonical base unit. */
  quantityDeltaBase: string;
  unitCostPaisaPerBase?: string;
  occurredAt: Date;
  actorId: string;
  source: StockMovementSource;
  note?: string;
}

export interface StockMovementRecord extends StockMovementInput {
  id: string;
  createdAt: Date;
}

/** Convert a decimal string to a scaled BigInt without floating-point arithmetic. */
export function decimalToScaledInteger(value: string, scale: number): bigint {
  if (!Number.isInteger(scale) || scale < 0) throw new Error("Scale must be a non-negative integer");
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) throw new Error(`Invalid decimal quantity: ${value}`);
  const [, sign, whole, fraction = ""] = match;
  if (fraction.length > scale) throw new Error(`Quantity has more than ${scale} decimal places`);
  const factor = 10n ** BigInt(scale);
  const fractionalPart = BigInt((fraction + "0".repeat(scale)).slice(0, scale) || "0");
  const absolute = BigInt(whole) * factor + fractionalPart;
  return sign === "-" ? -absolute : absolute;
}

/** Sum ledger quantities at a fixed decimal scale; negative balances are valid only when policy permits. */
export function calculateBalance(movements: readonly Pick<StockMovementRecord, "quantityDeltaBase">[], scale = 6): bigint {
  return movements.reduce((balance, movement) => balance + decimalToScaledInteger(movement.quantityDeltaBase, scale), 0n);
}

export function validateMovement(input: StockMovementInput): void {
  if (!input.inventoryItemId.trim()) throw new Error("Inventory item is required");
  if (!input.actorId.trim()) throw new Error("Actor is required");
  if (Number.isNaN(input.occurredAt.getTime())) throw new Error("Movement timestamp is invalid");
  const amount = decimalToScaledInteger(input.quantityDeltaBase, 6);
  if (amount === 0n) throw new Error("Stock movement quantity cannot be zero");
  if (["PURCHASE_RECEIPT", "PRODUCTION_OUTPUT"].includes(input.source.kind) && amount < 0n) {
    throw new Error(`${input.source.kind} movements must increase stock`);
  }
  if (["PRODUCTION_ISSUE", "DISPATCH"].includes(input.source.kind) && amount > 0n) {
    throw new Error(`${input.source.kind} movements must decrease stock`);
  }
}
