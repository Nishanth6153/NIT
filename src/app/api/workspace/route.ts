import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { jsonSafe, requireApiUser } from "@/server/api";
import { receivablesReport, stockSummary } from "@/server/reports/reports";

export async function GET(request: NextRequest) {
  const access = await requireApiUser(Role.SALESMAN, Role.ADMIN, Role.PRODUCTION, Role.AUDITOR, Role.OWNER);
  if (!access.user) return access.response;
  try {
    const isSalesman = access.user.roles.includes(Role.SALESMAN) && !access.user.roles.some((role) => ([Role.ADMIN, Role.PRODUCTION, Role.AUDITOR, Role.OWNER] as Role[]).includes(role));
    const from = request.nextUrl.searchParams.get("from");
    const to = request.nextUrl.searchParams.get("to");
    const range = from && to && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to)) ? { gte: new Date(from), lt: new Date(to) } : undefined;
    const [orders, customers, products, inventory, suppliers, boms, purchases, runs, invoices, receivables] = await Promise.all([
      prisma.salesOrder.findMany({ where: { ...(isSalesman ? { salesmanId: access.user.id } : {}), ...(range ? { submittedAt: range } : {}) }, orderBy: { submittedAt: "desc" }, take: 100, include: { customer: true, salesman: { select: { name: true } }, lines: { include: { product: true } }, invoice: { include: { lines: true, dispatches: { include: { lines: true } }, allocations: true } } } }),
      prisma.customer.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 500 }),
      prisma.product.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { inventoryItem: true, bomVersions: { where: { active: true }, orderBy: { version: "desc" }, take: 1 } } }),
      stockSummary(prisma),
      prisma.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 500 }),
      prisma.bom.findMany({ where: { active: true }, orderBy: [{ product: { name: "asc" } }, { version: "desc" }], include: { product: true, lines: { include: { inventoryItem: true } } } }),
      isSalesman ? Promise.resolve([]) : prisma.purchase.findMany({ orderBy: { purchasedAt: "desc" }, take: 50, include: { supplier: true, lines: { include: { inventoryItem: true } } } }),
      isSalesman ? Promise.resolve([]) : prisma.productionRun.findMany({ orderBy: { runAt: "desc" }, take: 50, include: { bom: { include: { product: true } }, issues: { include: { inventoryItem: true } }, outputs: true, overheads: true } }),
      isSalesman ? Promise.resolve([]) : prisma.invoice.findMany({ where: { cancelledAt: null }, orderBy: { issuedAt: "desc" }, take: 50, include: { customer: true, lines: true, allocations: true, salesOrder: { select: { orderNumber: true, status: true } } } }),
      isSalesman ? Promise.resolve([]) : receivablesReport(new Date(), prisma),
    ]);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [todayOrders, awaitingApproval, invoiceTotals] = await Promise.all([
      prisma.salesOrder.count({ where: { ...(isSalesman ? { salesmanId: access.user.id } : {}), submittedAt: { gte: today } } }),
      isSalesman ? Promise.resolve(0) : prisma.salesOrder.count({ where: { status: "SUBMITTED" } }),
      isSalesman ? Promise.resolve({ _sum: { totalPaisa: null as bigint | null } }) : prisma.invoice.aggregate({ where: { issuedAt: { gte: today }, cancelledAt: null }, _sum: { totalPaisa: true } }),
    ]);
    return NextResponse.json(jsonSafe({ user: access.user, orders, customers, products, inventory, suppliers: isSalesman ? [] : suppliers, boms: isSalesman || access.user.roles.includes(Role.AUDITOR) ? [] : boms, purchases, runs, invoices, receivables, stats: { todayOrders, awaitingApproval, salesTodayPaisa: invoiceTotals._sum.totalPaisa ?? 0n } }));
  } catch (error) {
    console.error("workspace load failed", error);
    return NextResponse.json({ error: "Workspace data could not be loaded." }, { status: 503 });
  }
}
