import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../db/prisma";

export interface DateRange { from: Date; to: Date; }
const range = (r: DateRange) => ({ gte: r.from, lt: r.to });

export async function salesRegister(r: DateRange, db: PrismaClient = prisma) {
  return db.invoice.findMany({ where: { issuedAt: range(r), cancelledAt: null }, orderBy: { issuedAt: "asc" }, include: { customer: true, lines: { include: { product: true } } } });
}

export async function gstOutwardSummary(r: DateRange, db: PrismaClient = prisma) {
  const invoices = await db.invoice.findMany({ where: { issuedAt: range(r), cancelledAt: null }, include: { customer: true } });
  const groups = new Map<string, { state: string; invoices: number; taxablePaisa: bigint; cgstPaisa: bigint; sgstPaisa: bigint; igstPaisa: bigint; totalPaisa: bigint }>();
  for (const invoice of invoices) {
    const group = groups.get(invoice.placeOfSupply) ?? { state: invoice.placeOfSupply, invoices: 0, taxablePaisa: 0n, cgstPaisa: 0n, sgstPaisa: 0n, igstPaisa: 0n, totalPaisa: 0n };
    group.invoices++; group.taxablePaisa += invoice.taxablePaisa; group.cgstPaisa += invoice.cgstPaisa; group.sgstPaisa += invoice.sgstPaisa; group.igstPaisa += invoice.igstPaisa; group.totalPaisa += invoice.totalPaisa;
    groups.set(invoice.placeOfSupply, group);
  }
  return [...groups.values()];
}

export async function purchaseRegister(r: DateRange, db: PrismaClient = prisma) {
  return db.purchase.findMany({ where: { purchasedAt: range(r), status: "RECEIVED" }, orderBy: { purchasedAt: "asc" }, include: { supplier: true, lines: { include: { inventoryItem: true } } } });
}

export async function stockSummary(db: PrismaClient = prisma) {
  const items = await db.inventoryItem.findMany({ where: { active: true }, orderBy: [{ kind: "asc" }, { name: "asc" }] });
  return Promise.all(items.map(async (item) => {
    const aggregate = await db.stockMovement.aggregate({ where: { inventoryItemId: item.id }, _sum: { quantityDeltaBase: true } });
    return { itemId: item.id, code: item.code, name: item.name, kind: item.kind, unit: item.baseUnit, quantity: (aggregate._sum.quantityDeltaBase ?? new Prisma.Decimal(0)).toString() };
  }));
}

export async function stockLedgerReport(r: DateRange, db: PrismaClient = prisma) {
  return db.stockMovement.findMany({ where: { occurredAt: range(r) }, orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }], include: { inventoryItem: true, actor: { select: { name: true } }, purchaseLine: { include: { purchase: true } }, productionMaterialIssue: { include: { productionRun: true } }, productionOutput: { include: { productionRun: true } }, dispatchLine: { include: { dispatch: true } }, adjustmentLine: { include: { adjustment: true } }, reversalOf: true } });
}

export async function productionReport(r: DateRange, db: PrismaClient = prisma) {
  return db.productionRun.findMany({ where: { runAt: range(r), status: "POSTED" }, orderBy: { runAt: "asc" }, include: { bom: { include: { product: true } }, issues: { include: { inventoryItem: true } }, outputs: true, overheads: true } });
}

export async function receivablesReport(asOf: Date, db: PrismaClient = prisma) {
  const invoices = await db.invoice.findMany({ where: { issuedAt: { lte: asOf }, cancelledAt: null }, include: { customer: true, allocations: { include: { payment: true } } } });
  return invoices.map((invoice) => {
    const paid = invoice.allocations.reduce((sum, entry) => sum + entry.amountPaisa, 0n);
    const outstanding = invoice.totalPaisa - paid;
    const days = Math.max(0, Math.floor((asOf.getTime() - invoice.issuedAt.getTime()) / 86_400_000));
    return { invoiceNumber: invoice.invoiceNumber, customer: invoice.customer.name, issuedAt: invoice.issuedAt, totalPaisa: invoice.totalPaisa, paidPaisa: paid, outstandingPaisa: outstanding, ageingDays: days, ageingBucket: days <= 30 ? "0-30" : days <= 60 ? "31-60" : days <= 90 ? "61-90" : "90+" };
  }).filter((row) => row.outstandingPaisa > 0n);
}

export function toCsv(rows: readonly Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const columns = Object.keys(rows[0]);
  const cell = (value: unknown) => {
    const text = value instanceof Date ? value.toISOString() : typeof value === "bigint" ? value.toString() : String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [columns.join(","), ...rows.map((row) => columns.map((column) => cell(row[column])).join(","))].join("\r\n");
}

export async function latestProductCost(productId: string, db: PrismaClient = prisma) {
  const [product, latestRun] = await Promise.all([
    db.product.findUniqueOrThrow({ where: { id: productId } }),
    db.productionRun.findFirst({ where: { bom: { productId }, status: "POSTED", costPerPacketPaisa: { not: null } }, orderBy: { runAt: "desc" } }),
  ]);
  if (!latestRun?.costPerPacketPaisa) return { product: product.name, costPerPacketPaisa: null, sellingPricePaisa: product.sellingPricePaisa, marginPaisa: null };
  const cost = new Prisma.Decimal(latestRun.costPerPacketPaisa);
  const margin = new Prisma.Decimal(product.sellingPricePaisa.toString()).sub(cost);
  return { product: product.name, costPerPacketPaisa: cost.toFixed(2), sellingPricePaisa: product.sellingPricePaisa, marginPaisa: margin.toFixed(2), runAt: latestRun.runAt };
}
