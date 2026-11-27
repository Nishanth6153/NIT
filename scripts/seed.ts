import "dotenv/config";
import { Role, InventoryKind, CustomerKind } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";
import { prisma } from "../src/server/db/prisma.js";

const demoPassword = "Demo@NIT2026";
const salt = randomBytes(16).toString("hex");
const demoPasswordHash = `scrypt:${salt}:${scryptSync(demoPassword, salt, 64).toString("hex")}`;

async function main() {
  const owner = await prisma.user.upsert({
    where: { email: "owner@demo.local" },
    update: { passwordHash: demoPasswordHash },
    create: { name: "Demo Owner", email: "owner@demo.local", passwordHash: demoPasswordHash },
  });
  await prisma.userRole.upsert({ where: { userId_role: { userId: owner.id, role: Role.OWNER } }, update: {}, create: { userId: owner.id, role: Role.OWNER } });
  for (const [name, email, role] of [
    ["Demo Admin", "admin@demo.local", Role.ADMIN],
    ["Demo Production", "production@demo.local", Role.PRODUCTION],
    ["Salesman A", "sales-a@demo.local", Role.SALESMAN],
    ["Salesman B", "sales-b@demo.local", Role.SALESMAN],
    ["Demo Auditor", "auditor@demo.local", Role.AUDITOR],
  ] as const) {
    const user = await prisma.user.upsert({ where: { email }, update: { passwordHash: demoPasswordHash }, create: { name, email, passwordHash: demoPasswordHash } });
    await prisma.userRole.upsert({ where: { userId_role: { userId: user.id, role } }, update: {}, create: { userId: user.id, role } });
  }

  const product = await prisma.product.upsert({
    where: { sku: "MURUKKU-200G" }, update: {},
    create: { sku: "MURUKKU-200G", name: "Murukku 200 g", packSizeGrams: 200, hsnCode: "DEMO-HSN", gstRatePercent: "5.00", sellingPricePaisa: 5000n },
  });
  const stockItems = [
    { code: "FLOUR", name: "Flour", kind: InventoryKind.RAW_MATERIAL, baseUnit: "g", productId: null, opening: "100000", openingUnitCost: "4.2", conversions: [["kg", "1000"]] },
    { code: "OIL", name: "Cooking oil", kind: InventoryKind.RAW_MATERIAL, baseUnit: "ml", productId: null, opening: "30000", openingUnitCost: "14", conversions: [["L", "1000"]] },
    { code: "SPICE", name: "Salt and spice mix", kind: InventoryKind.RAW_MATERIAL, baseUnit: "g", productId: null, opening: "5000", openingUnitCost: "20", conversions: [["kg", "1000"]] },
    { code: "POUCH-200G", name: "200 g pouch", kind: InventoryKind.PACKAGING, baseUnit: "piece", productId: null, opening: "500", openingUnitCost: "250", conversions: [] },
    { code: "CARTON-20", name: "Carton (20 packets)", kind: InventoryKind.PACKAGING, baseUnit: "piece", productId: null, opening: "30", openingUnitCost: "1500", conversions: [] },
    { code: "MURUKKU-200G-FG", name: "Murukku 200 g finished goods", kind: InventoryKind.FINISHED_GOOD, baseUnit: "packet", productId: product.id, opening: "50", openingUnitCost: null, conversions: [] },
  ] as const;

  const items = new Map<string, string>();
  for (const item of stockItems) {
    const record = await prisma.inventoryItem.upsert({
      where: { code: item.code }, update: {},
      create: { code: item.code, name: item.name, kind: item.kind, baseUnit: item.baseUnit, productId: item.productId },
    });
    items.set(item.code, record.id);
    for (const [fromUnit, factor] of item.conversions) {
      await prisma.unitConversion.upsert({
        where: { inventoryItemId_fromUnit: { inventoryItemId: record.id, fromUnit } }, update: {},
        create: { inventoryItemId: record.id, fromUnit, toBaseFactor: factor },
      });
    }
  }

  const supplier = await prisma.supplier.upsert({ where: { code: "SUPPLIER-DEMO" }, update: {}, create: { code: "SUPPLIER-DEMO", name: "Demo Flour Supplier", state: "Tamil Nadu" } });
  void supplier;
  await prisma.customer.upsert({ where: { code: "RETAILER-A" }, update: {}, create: { code: "RETAILER-A", name: "Retailer A", kind: CustomerKind.RETAILER, state: "Tamil Nadu" } });
  await prisma.customer.upsert({ where: { code: "DISTRIBUTOR-B" }, update: {}, create: { code: "DISTRIBUTOR-B", name: "Distributor B", kind: CustomerKind.DISTRIBUTOR, state: "Karnataka" } });

  const bom = await prisma.bom.upsert({
    where: { productId_version: { productId: product.id, version: 1 } }, update: {},
    create: { productId: product.id, version: 1, expectedOutput: "200", outputUnit: "packet", lines: { create: [
      { inventoryItemId: items.get("FLOUR")!, quantityBase: "40000", unit: "kg" },
      { inventoryItemId: items.get("OIL")!, quantityBase: "10000", unit: "L" },
      { inventoryItemId: items.get("SPICE")!, quantityBase: "1200", unit: "kg" },
      { inventoryItemId: items.get("POUCH-200G")!, quantityBase: "200", unit: "piece" },
      { inventoryItemId: items.get("CARTON-20")!, quantityBase: "10", unit: "piece" },
    ] } },
  });

  const opening = await prisma.stockAdjustment.upsert({
    where: { number: "OPENING-BENCHMARK-2026" }, update: {},
    create: { number: "OPENING-BENCHMARK-2026", reason: "Benchmark opening balances", createdById: owner.id },
  });
  for (const item of stockItems) {
    const inventoryItemId = items.get(item.code)!;
    const line = await prisma.stockAdjustmentLine.upsert({
      where: { adjustmentId_inventoryItemId: { adjustmentId: opening.id, inventoryItemId } }, update: {},
      create: { adjustmentId: opening.id, inventoryItemId, quantityDeltaBase: item.opening },
    });
    const sourceKey = `OPENING_BALANCE:${line.id}`;
    await prisma.stockMovement.upsert({
      where: { sourceKey }, update: {},
      create: { sourceKey, inventoryItemId, kind: "OPENING_BALANCE", quantityDeltaBase: item.opening, unitCostPaisaPerBase: item.openingUnitCost, actorId: owner.id, adjustmentLineId: line.id },
    });
  }
  console.info(`Benchmark masters and opening ledger seeded (BOM ${bom.id}).`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
