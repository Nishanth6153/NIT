import "dotenv/config";
import { prisma } from "../src/server/db/prisma.js";
import { postProductionRun, receivePurchase } from "../src/server/production/production.js";

async function main() {
  const [admin, productionUser, supplier, bom, flour, oil, spice, pouch, carton] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "admin@demo.local" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "production@demo.local" } }),
    prisma.supplier.findUniqueOrThrow({ where: { code: "SUPPLIER-DEMO" } }),
    prisma.bom.findUniqueOrThrow({ where: { productId_version: { productId: (await prisma.product.findUniqueOrThrow({ where: { sku: "MURUKKU-200G" } })).id, version: 1 } } }),
    prisma.inventoryItem.findUniqueOrThrow({ where: { code: "FLOUR" } }),
    prisma.inventoryItem.findUniqueOrThrow({ where: { code: "OIL" } }),
    prisma.inventoryItem.findUniqueOrThrow({ where: { code: "SPICE" } }),
    prisma.inventoryItem.findUniqueOrThrow({ where: { code: "POUCH-200G" } }),
    prisma.inventoryItem.findUniqueOrThrow({ where: { code: "CARTON-20" } }),
  ]);

  await receivePurchase({
    number: "BENCHMARK-FLOUR-60KG",
    supplierId: supplier.id,
    actorId: admin.id,
    receivedAt: new Date("2026-11-01T09:00:00.000Z"),
    lines: [{ inventoryItemId: flour.id, quantityBase: "60000", purchaseUnit: "kg", baseUnitsPerPurchaseUnit: "1000", unitRatePaisa: 4500n }],
  });

  const result = await postProductionRun({
    runNumber: "BENCHMARK-MURUKKU-RUN-1",
    bomId: bom.id,
    actorId: productionUser.id,
    runAt: new Date("2026-11-02T09:00:00.000Z"),
    batchCount: "1",
    actualGoodOutput: "188",
    actualMaterialUseBase: {
      [flour.id]: "40000",
      [oil.id]: "10500",
      [spice.id]: "1200",
      [pouch.id]: "194",
      [carton.id]: "9",
    },
    wastageBase: { [pouch.id]: "6" },
    varianceTolerancePercent: "3",
    overheads: [{ category: "Labour", amountPaisa: 120000n }, { category: "Gas and power", amountPaisa: 60000n }],
  });
  console.info(JSON.stringify({
    runNumber: result.runNumber,
    plannedOutput: result.plannedOutput.toString(),
    actualGood: result.actualGood.toString(),
    yieldVariancePercent: result.yieldVariancePercent,
    yieldFlagged: result.yieldFlagged,
    consumptionVariance: result.consumptionVariance,
    materialCostPaisa: result.materialCostPaisa?.toString(),
    overheadCostPaisa: result.overheadCostPaisa?.toString(),
    costPerPacketPaisa: result.costPerPacketPaisa?.toString(),
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
