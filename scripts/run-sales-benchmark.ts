import "dotenv/config";
import { prisma } from "../src/server/db/prisma.js";
import { approveSalesOrder, issueInvoice, recordDispatch, recordPayment, submitSalesOrder } from "../src/server/sales/sales.js";

async function main() {
  const [salesA, salesB, admin, retailer, distributor, product] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "sales-a@demo.local" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "sales-b@demo.local" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "admin@demo.local" } }),
    prisma.customer.findUniqueOrThrow({ where: { code: "RETAILER-A" } }),
    prisma.customer.findUniqueOrThrow({ where: { code: "DISTRIBUTOR-B" } }),
    prisma.product.findUniqueOrThrow({ where: { sku: "MURUKKU-200G" } }),
  ]);
  const orderA = await submitSalesOrder({ orderNumber: "BENCHMARK-ORDER-RETAILER-A", customerId: retailer.id, salesmanId: salesA.id, lines: [{ productId: product.id, quantity: 150 }] });
  await approveSalesOrder(orderA.id, admin.id);
  const invoice = await issueInvoice(orderA.id, new Date("2026-11-03T09:00:00.000Z"));
  await recordDispatch(invoice.id, "BENCHMARK-DISPATCH-A", admin.id, new Date("2026-11-03T10:00:00.000Z"));
  const payment = await recordPayment({ customerId: retailer.id, invoiceId: invoice.id, actorId: admin.id, amountPaisa: 400000n, receivedAt: new Date("2026-11-04T09:00:00.000Z"), method: "BANK_TRANSFER" });

  const orderB = await submitSalesOrder({ orderNumber: "BENCHMARK-ORDER-DISTRIBUTOR-B", customerId: distributor.id, salesmanId: salesB.id, lines: [{ productId: product.id, quantity: 120 }] });
  let shortage = "No shortage";
  try { await approveSalesOrder(orderB.id, admin.id); }
  catch (error) { shortage = error instanceof Error ? error.message : String(error); }

  console.info(JSON.stringify({
    invoiceNumber: invoice.invoiceNumber,
    taxablePaisa: invoice.taxablePaisa.toString(),
    cgstPaisa: invoice.cgstPaisa.toString(),
    sgstPaisa: invoice.sgstPaisa.toString(),
    totalPaisa: invoice.totalPaisa.toString(),
    retailerOutstandingPaisa: payment.outstandingPaisa.toString(),
    distributorShortage: shortage,
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
