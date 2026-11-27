import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../db/prisma";
import { postStockMovementInTransaction } from "../inventory/stock-ledger";
import { calculateVariance } from "../../domain/production/variance";
import { writeAuditEvent } from "../audit/write";

export interface PurchaseReceiptInput {
  number: string;
  supplierId: string;
  actorId: string;
  receivedAt: Date;
  lines: Array<{ inventoryItemId: string; quantityBase: string; purchaseUnit: string; baseUnitsPerPurchaseUnit: string; unitRatePaisa: bigint }>;
}

export async function receivePurchase(input: PurchaseReceiptInput, db: PrismaClient = prisma) {
  if (!input.lines.length || input.lines.some((line) => new Prisma.Decimal(line.quantityBase).lte(0) || new Prisma.Decimal(line.baseUnitsPerPurchaseUnit).lte(0) || line.unitRatePaisa < 0n)) throw new Error("Purchase quantities, unit conversions and rates must be valid positive values");
  return db.$transaction(async (tx) => {
    const existing = await tx.purchase.findUnique({ where: { documentNumber: input.number }, include: { lines: true } });
    if (existing?.status === "RECEIVED") return existing;
    if (existing) throw new Error(`Purchase ${input.number} already exists in ${existing.status} state`);
    const purchase = await tx.purchase.create({
      data: {
        supplierId: input.supplierId,
        documentNumber: input.number,
        purchasedAt: input.receivedAt,
        receivedAt: input.receivedAt,
        status: "RECEIVED",
        createdById: input.actorId,
        lines: { create: input.lines.map((line) => ({
          inventoryItemId: line.inventoryItemId,
          quantityBase: new Prisma.Decimal(line.quantityBase),
          purchaseUnit: line.purchaseUnit,
          baseUnitsPerPurchaseUnit: new Prisma.Decimal(line.baseUnitsPerPurchaseUnit),
          unitRatePaisa: line.unitRatePaisa,
        })) },
      },
      include: { lines: true },
    });
    for (const line of purchase.lines) {
      await postStockMovementInTransaction(tx, {
        inventoryItemId: line.inventoryItemId,
        quantityDeltaBase: line.quantityBase.toString(),
        occurredAt: input.receivedAt,
        actorId: input.actorId,
        source: { kind: "PURCHASE_RECEIPT", purchaseLineId: line.id },
        unitCostPaisaPerBase: new Prisma.Decimal(line.unitRatePaisa.toString()).div(line.baseUnitsPerPurchaseUnit).toString(),
      });
    }
    await writeAuditEvent(tx, { entityType: "Purchase", entityId: purchase.id, action: "RECEIVED", actorId: input.actorId, afterData: { documentNumber: purchase.documentNumber, lines: purchase.lines.map((line) => ({ inventoryItemId: line.inventoryItemId, quantityBase: line.quantityBase.toString() })) } });
    return purchase;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export interface ProductionRunInput {
  runNumber: string;
  bomId: string;
  actorId: string;
  runAt: Date;
  batchCount: string;
  actualGoodOutput: string;
  actualMaterialUseBase: Record<string, string>;
  wastageBase?: Record<string, string>;
  varianceTolerancePercent?: string;
  overheads?: Array<{ category: string; amountPaisa: bigint }>;
}

async function weightedAverageCost(tx: Prisma.TransactionClient, inventoryItemId: string, at: Date): Promise<Prisma.Decimal> {
  const entries = await tx.stockMovement.findMany({ where: { inventoryItemId, quantityDeltaBase: { gt: 0 }, occurredAt: { lte: at }, unitCostPaisaPerBase: { not: null } }, select: { quantityDeltaBase: true, unitCostPaisaPerBase: true } });
  let quantity = new Prisma.Decimal(0);
  let value = new Prisma.Decimal(0);
  for (const entry of entries) {
    quantity = quantity.add(entry.quantityDeltaBase);
    value = value.add(entry.quantityDeltaBase.mul(entry.unitCostPaisaPerBase!));
  }
  if (quantity.isZero()) throw new Error(`No valuation cost is available for inventory item ${inventoryItemId}`);
  return value.div(quantity);
}

export async function postProductionRun(input: ProductionRunInput, db: PrismaClient = prisma) {
  return db.$transaction(async (tx) => {
    const existing = await tx.productionRun.findUnique({ where: { runNumber: input.runNumber }, include: { issues: { include: { inventoryItem: true } }, outputs: true } });
    if (existing?.status === "POSTED") {
      const tolerance = new Prisma.Decimal(input.varianceTolerancePercent ?? "3");
      const yieldVariance = calculateVariance(existing.plannedOutput.toString(), existing.actualGood.toString(), tolerance.toString());
      const consumption = existing.issues.map((issue) => {
        return { item: issue.inventoryItem.name, planned: issue.plannedBase.toString(), actual: issue.actualBase.toString(), ...calculateVariance(issue.plannedBase.toString(), issue.actualBase.toString(), tolerance.toString()) };
      });
      return { ...existing, expectedOutput: existing.plannedOutput.toString(), actualGood: existing.actualGood.toString(), yieldVariancePercent: yieldVariance.variancePercent, yieldFlagged: yieldVariance.flagged, consumptionVariance: consumption };
    }
    if (existing) throw new Error(`Run ${input.runNumber} exists in ${existing.status} state`);

    const bom = await tx.bom.findUnique({
      where: { id: input.bomId },
      include: { lines: { include: { inventoryItem: true } }, product: { include: { inventoryItem: true } } },
    });
    if (!bom || !bom.active) throw new Error("An active BOM is required");
    if (!bom.product.inventoryItem) throw new Error("Product must have a finished-goods inventory item");
    const batchCount = new Prisma.Decimal(input.batchCount);
    if (batchCount.lte(0)) throw new Error("Batch count must be positive");
    if (!Number.isSafeInteger(Number(input.actualGoodOutput)) || Number(input.actualGoodOutput) < 0) throw new Error("Good output must be a whole packet count");
    if (Object.keys(input.actualMaterialUseBase).some((itemId) => !bom.lines.some((line) => line.inventoryItemId === itemId))) throw new Error("Material use contains an item that is not in the selected BOM");
    if (input.overheads?.some((entry) => entry.amountPaisa < 0n)) throw new Error("Production overheads cannot be negative");

    const issueRows = bom.lines.map((line) => {
      const planned = line.quantityBase.mul(batchCount);
      const actual = new Prisma.Decimal(input.actualMaterialUseBase[line.inventoryItemId] ?? planned.toString());
      const wastage = new Prisma.Decimal(input.wastageBase?.[line.inventoryItemId] ?? "0");
      if (actual.lt(0) || wastage.lt(0) || wastage.gt(actual)) throw new Error(`Invalid use/wastage for ${line.inventoryItem.name}`);
      return { line, planned, actual, wastage };
    });
    const expectedOutput = bom.expectedOutput.mul(batchCount);
    const actualGood = new Prisma.Decimal(input.actualGoodOutput);
    if (actualGood.lt(0)) throw new Error("Good output cannot be negative");

    const run = await tx.productionRun.create({
      data: {
        runNumber: input.runNumber, bomId: bom.id, status: "POSTED", plannedOutput: expectedOutput,
        actualGood, createdById: input.actorId, runAt: input.runAt, postedAt: new Date(),
        overheadCostPaisa: input.overheads?.reduce((sum, entry) => sum + entry.amountPaisa, 0n) ?? 0n,
        issues: { create: issueRows.map(({ line, planned, actual, wastage }) => ({
          inventoryItemId: line.inventoryItemId, plannedBase: planned, actualBase: actual,
          wastageBase: wastage, unit: line.unit,
        })) },
        overheads: { create: input.overheads?.map((entry) => ({ category: entry.category, amountPaisa: entry.amountPaisa })) },
        outputs: { create: [{ inventoryItemId: bom.product.inventoryItem.id, goodQuantityBase: actualGood }] },
      },
      include: { issues: true, outputs: true },
    });

    let materialCost = new Prisma.Decimal(0);
    for (const issue of run.issues) {
      const unitCost = await weightedAverageCost(tx, issue.inventoryItemId, input.runAt);
      materialCost = materialCost.add(issue.actualBase.mul(unitCost));
      await postStockMovementInTransaction(tx, {
        inventoryItemId: issue.inventoryItemId, quantityDeltaBase: issue.actualBase.negated().toString(),
        unitCostPaisaPerBase: unitCost.toString(),
        occurredAt: input.runAt, actorId: input.actorId,
        source: { kind: "PRODUCTION_ISSUE", productionMaterialIssueId: issue.id },
      });
    }
    const totalCost = materialCost.add(run.overheadCostPaisa.toString());
    const costPerPacket = actualGood.isZero() ? null : totalCost.div(actualGood);
    await tx.productionRun.update({ where: { id: run.id }, data: { materialCostPaisa: BigInt(materialCost.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toFixed(0)), costPerPacketPaisa: costPerPacket } });
    for (const output of run.outputs) {
      await postStockMovementInTransaction(tx, {
        inventoryItemId: output.inventoryItemId, quantityDeltaBase: output.goodQuantityBase.toString(),
        unitCostPaisaPerBase: costPerPacket?.toString(),
        occurredAt: input.runAt, actorId: input.actorId,
        source: { kind: "PRODUCTION_OUTPUT", productionOutputId: output.id },
      });
    }

    const tolerance = new Prisma.Decimal(input.varianceTolerancePercent ?? "3");
    const consumptionVariance = issueRows.map(({ line, planned, actual }) => ({ item: line.inventoryItem.name, planned: planned.toString(), actual: actual.toString(), ...calculateVariance(planned.toString(), actual.toString(), tolerance.toString()) }));
    const yieldVariance = calculateVariance(expectedOutput.toString(), actualGood.toString(), tolerance.toString());
    await writeAuditEvent(tx, { entityType: "ProductionRun", entityId: run.id, action: "POSTED", actorId: input.actorId, afterData: { runNumber: run.runNumber, plannedOutput: expectedOutput.toString(), actualGood: actualGood.toString(), yieldVariancePercent: yieldVariance.variancePercent, materialCostPaisa: materialCost.toString(), overheadCostPaisa: run.overheadCostPaisa.toString() } });
    return { ...run, expectedOutput: expectedOutput.toString(), actualGood: actualGood.toString(), yieldVariancePercent: yieldVariance.variancePercent, yieldFlagged: yieldVariance.flagged, consumptionVariance };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
