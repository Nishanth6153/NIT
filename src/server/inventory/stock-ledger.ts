import { Prisma, PrismaClient, type MovementKind } from "@prisma/client";
import { validateMovement, type StockMovementInput } from "../../domain/inventory/ledger";
import { prisma } from "../db/prisma";
type Db = PrismaClient | Prisma.TransactionClient;

function sourceColumns(input: StockMovementInput): Prisma.StockMovementUncheckedCreateInput {
  const common = {
    inventoryItemId: input.inventoryItemId,
    kind: input.source.kind as MovementKind,
    quantityDeltaBase: new Prisma.Decimal(input.quantityDeltaBase),
    unitCostPaisaPerBase: input.unitCostPaisaPerBase ? new Prisma.Decimal(input.unitCostPaisaPerBase) : undefined,
    occurredAt: input.occurredAt,
    actorId: input.actorId,
    sourceKey: `${input.source.kind}:${sourceId(input)}`,
    note: input.note,
  };
  switch (input.source.kind) {
    case "PURCHASE_RECEIPT": return { ...common, purchaseLineId: input.source.purchaseLineId };
    case "PRODUCTION_ISSUE": return { ...common, productionMaterialIssueId: input.source.productionMaterialIssueId };
    case "PRODUCTION_OUTPUT": return { ...common, productionOutputId: input.source.productionOutputId };
    case "DISPATCH": return { ...common, dispatchLineId: input.source.dispatchLineId };
    case "OPENING_BALANCE":
    case "ADJUSTMENT": return { ...common, adjustmentLineId: input.source.adjustmentLineId };
    case "REVERSAL": return { ...common, reversalOfId: input.source.reversalOfId };
  }
  throw new Error("Unsupported movement source");
}

function sourceId(input: StockMovementInput): string {
  const source = input.source;
  switch (source.kind) {
    case "PURCHASE_RECEIPT": return source.purchaseLineId;
    case "PRODUCTION_ISSUE": return source.productionMaterialIssueId;
    case "PRODUCTION_OUTPUT": return source.productionOutputId;
    case "DISPATCH": return source.dispatchLineId;
    case "OPENING_BALANCE":
    case "ADJUSTMENT": return source.adjustmentLineId;
    case "REVERSAL": return source.reversalOfId;
  }
  throw new Error("Unsupported movement source");
}

/** Insert one ledger entry inside an existing transaction. */
export async function postStockMovementInTransaction(tx: Prisma.TransactionClient, input: StockMovementInput) {
  validateMovement(input);
    const data = sourceColumns(input);
    const existing = await tx.stockMovement.findUnique({ where: { sourceKey: data.sourceKey } });
    if (existing) {
      if (existing.inventoryItemId !== input.inventoryItemId || !existing.quantityDeltaBase.eq(input.quantityDeltaBase)) {
        throw new Error(`Source ${data.sourceKey} was already posted with different stock data`);
      }
      return existing;
    }
    if (input.source.kind === "REVERSAL") {
      const original = await tx.stockMovement.findUnique({ where: { id: input.source.reversalOfId } });
      if (!original) throw new Error("Cannot reverse a stock movement that does not exist");
      if (original.inventoryItemId !== input.inventoryItemId || !original.quantityDeltaBase.negated().eq(input.quantityDeltaBase)) {
        throw new Error("A reversal must use the original item and exactly opposite quantity");
      }
    }
    const before = await tx.stockMovement.aggregate({
      where: { inventoryItemId: input.inventoryItemId },
      _sum: { quantityDeltaBase: true },
    });
    const current = before._sum.quantityDeltaBase ?? new Prisma.Decimal(0);
    const next = current.add(new Prisma.Decimal(input.quantityDeltaBase));
    if (next.isNegative()) {
      throw new Error(`Insufficient stock for inventory item ${input.inventoryItemId}`);
    }
    return tx.stockMovement.create({ data });
}

/** Post one immutable ledger entry. Serializable isolation prevents concurrent overselling. */
export async function postStockMovement(input: StockMovementInput, db: PrismaClient = prisma) {
  return db.$transaction((tx) => postStockMovementInTransaction(tx, input), {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });
}

export async function getStockBalance(inventoryItemId: string, db: Db = prisma): Promise<Prisma.Decimal> {
  const result = await db.stockMovement.aggregate({
    where: { inventoryItemId },
    _sum: { quantityDeltaBase: true },
  });
  return result._sum.quantityDeltaBase ?? new Prisma.Decimal(0);
}

export async function getStockLedger(inventoryItemId: string, db: Db = prisma) {
  return db.stockMovement.findMany({
    where: { inventoryItemId },
    orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
    include: {
      actor: { select: { id: true, name: true } },
      purchaseLine: { select: { id: true, purchaseId: true } },
      productionMaterialIssue: { select: { id: true, productionRunId: true } },
      productionOutput: { select: { id: true, productionRunId: true } },
      dispatchLine: { select: { id: true, dispatchId: true } },
      adjustmentLine: { select: { id: true, adjustmentId: true } },
      reversalOf: { select: { id: true, sourceKey: true } },
    },
  });
}
