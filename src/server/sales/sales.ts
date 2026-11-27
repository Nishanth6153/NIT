import { OrderStatus, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../db/prisma";
import { postStockMovementInTransaction } from "../inventory/stock-ledger";
import { calculateTaxPaisa, financialYearAt, splitTaxPaisa } from "../../domain/sales/tax";
import { writeAuditEvent } from "../audit/write";

const COMPANY_STATE = process.env.COMPANY_STATE ?? "Tamil Nadu";

export interface NewOrder {
  orderNumber: string;
  customerId: string;
  salesmanId: string;
  lines: Array<{ productId: string; quantity: number; unitPricePaisa?: bigint }>;
}

export async function submitSalesOrder(input: NewOrder, db: PrismaClient = prisma) {
  if (!input.lines.length) throw new Error("An order must contain at least one product");
  if (input.lines.some((line) => !Number.isSafeInteger(line.quantity) || line.quantity <= 0)) throw new Error("Packet quantities must be positive whole numbers");
  if (new Set(input.lines.map((line) => line.productId)).size !== input.lines.length) throw new Error("Combine duplicate product lines before submitting the order");
  return db.$transaction(async (tx) => {
    const order = await tx.salesOrder.create({
      data: {
        orderNumber: input.orderNumber,
        customerId: input.customerId,
        salesmanId: input.salesmanId,
        status: OrderStatus.SUBMITTED,
        lines: { create: await Promise.all(input.lines.map(async (line) => {
          const product = await tx.product.findUniqueOrThrow({ where: { id: line.productId } });
          return { productId: product.id, quantity: line.quantity, unitPricePaisa: line.unitPricePaisa ?? product.sellingPricePaisa };
        })) },
      },
      include: { customer: true, lines: { include: { product: true } } },
    });
    await writeAuditEvent(tx, { entityType: "SalesOrder", entityId: order.id, action: "SUBMITTED", actorId: input.salesmanId, afterData: { orderNumber: order.orderNumber, customerId: order.customerId, status: order.status } });
    return order;
  });
}

export async function approveSalesOrder(orderId: string, approverId: string, adjustments: Array<{ lineId: string; quantity: number; unitPricePaisa: bigint }> = [], db: PrismaClient = prisma) {
  return db.$transaction(async (tx) => {
    let order = await tx.salesOrder.findUnique({ where: { id: orderId }, include: { lines: { include: { product: { include: { inventoryItem: true } } } } } });
    if (!order) throw new Error("Order not found");
    if (order.status !== OrderStatus.SUBMITTED) throw new Error(`Only submitted orders can be approved (current: ${order.status})`);
    for (const edit of adjustments) {
      if (!Number.isSafeInteger(edit.quantity) || edit.quantity <= 0 || edit.unitPricePaisa < 0n) throw new Error("Adjusted quantity and price are invalid");
      if (!order.lines.some((line) => line.id === edit.lineId)) throw new Error("Cannot adjust a line from another order");
      await tx.salesOrderLine.update({ where: { id: edit.lineId }, data: { quantity: edit.quantity, unitPricePaisa: edit.unitPricePaisa } });
    }
    if (adjustments.length) order = await tx.salesOrder.findUniqueOrThrow({ where: { id: orderId }, include: { lines: { include: { product: { include: { inventoryItem: true } } } } } });
    const reserved = await tx.salesOrder.findMany({
      where: { id: { not: order.id }, status: { in: [OrderStatus.APPROVED, OrderStatus.INVOICED] } },
      include: { lines: { include: { product: { include: { inventoryItem: true } } } }, invoice: { include: { dispatches: { include: { lines: true } } } } },
    });
    for (const line of order.lines) {
      const item = line.product.inventoryItem;
      if (!item) throw new Error(`${line.product.name} has no finished-goods inventory item`);
      const stock = await tx.stockMovement.aggregate({ where: { inventoryItemId: item.id }, _sum: { quantityDeltaBase: true } });
      const onHand = stock._sum.quantityDeltaBase ?? new Prisma.Decimal(0);
      let reservedQty = new Prisma.Decimal(0);
      for (const other of reserved) for (const otherLine of other.lines) {
        if (otherLine.product.inventoryItem?.id !== item.id) continue;
        const dispatched = other.invoice?.dispatches.flatMap((d) => d.lines).filter((d) => d.inventoryItemId === item.id).reduce((sum, d) => sum.add(d.quantityBase), new Prisma.Decimal(0)) ?? new Prisma.Decimal(0);
        reservedQty = reservedQty.add(otherLine.quantity).sub(dispatched);
      }
      const available = onHand.sub(reservedQty);
      if (available.lt(line.quantity)) throw new Error(`Insufficient stock for ${line.product.name}: requested ${line.quantity}, available ${available.toString()}`);
    }
    const approved = await tx.salesOrder.update({ where: { id: order.id }, data: { status: OrderStatus.APPROVED, approverId, approvedAt: new Date() } });
    await writeAuditEvent(tx, { entityType: "SalesOrder", entityId: order.id, action: "APPROVED", actorId: approverId, beforeData: { status: OrderStatus.SUBMITTED }, afterData: { status: OrderStatus.APPROVED, lines: order.lines.map((line) => ({ productId: line.productId, quantity: line.quantity.toString(), unitPricePaisa: line.unitPricePaisa.toString() })) } });
    return approved;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function rejectSalesOrder(orderId: string, approverId: string, reason: string, db: PrismaClient = prisma) {
  if (!reason.trim()) throw new Error("A rejection reason is required");
  return db.$transaction(async (tx) => {
    const order = await tx.salesOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== OrderStatus.SUBMITTED) throw new Error("Only submitted orders can be rejected");
    const rejected = await tx.salesOrder.update({ where: { id: orderId }, data: { status: OrderStatus.REJECTED, approverId, rejectedAt: new Date(), statusNote: reason } });
    await writeAuditEvent(tx, { entityType: "SalesOrder", entityId: orderId, action: "REJECTED", actorId: approverId, beforeData: { status: order.status }, afterData: { status: rejected.status, reason } });
    return rejected;
  });
}

export async function issueInvoice(orderId: string, issuedAt = new Date(), db: PrismaClient = prisma) {
  return db.$transaction(async (tx) => {
    const order = await tx.salesOrder.findUnique({ where: { id: orderId }, include: { customer: true, lines: { include: { product: true } } } });
    if (!order) throw new Error("Order not found");
    if (order.status === OrderStatus.INVOICED) return tx.invoice.findUniqueOrThrow({ where: { salesOrderId: orderId }, include: { lines: true } });
    if (order.status !== OrderStatus.APPROVED) throw new Error("Only approved orders can be invoiced");
    const financialYear = financialYearAt(issuedAt);
    const prefix = financialYear.replace("-", "/");
    const previous = await tx.invoice.count({ where: { financialYear } });
    const invoiceNumber = `${prefix}/${String(previous + 1).padStart(4, "0")}`;
    const lineAmounts = order.lines.map((line) => {
      const taxable = line.unitPricePaisa * BigInt(line.quantity.toFixed(0));
      return { line, taxable, tax: calculateTaxPaisa(taxable, line.product.gstRatePercent.toString()) };
    });
    const taxablePaisa = lineAmounts.reduce((sum, item) => sum + item.taxable, 0n);
    const tax = lineAmounts.reduce((sum, item) => sum + item.tax, 0n);
    const localSupply = order.customer.state.trim().toLocaleLowerCase() === COMPANY_STATE.toLocaleLowerCase();
    const taxSplit = lineAmounts.reduce((sum, item) => {
      const split = splitTaxPaisa(item.tax, localSupply);
      return { cgstPaisa: sum.cgstPaisa + split.cgstPaisa, sgstPaisa: sum.sgstPaisa + split.sgstPaisa, igstPaisa: sum.igstPaisa + split.igstPaisa };
    }, { cgstPaisa: 0n, sgstPaisa: 0n, igstPaisa: 0n });
    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber, financialYear, salesOrderId: order.id, customerId: order.customerId, customerGstin: order.customer.gstin,
        placeOfSupply: order.customer.state, taxablePaisa, ...taxSplit,
        totalPaisa: taxablePaisa + tax, issuedAt,
        lines: { create: lineAmounts.map(({ line, taxable }) => ({
          productId: line.productId, description: line.product.name, hsnCode: line.product.hsnCode,
          quantity: line.quantity, unitPricePaisa: line.unitPricePaisa,
          taxablePaisa: taxable, taxRatePercent: line.product.gstRatePercent,
        })) },
      }, include: { lines: true },
    });
    await tx.salesOrder.update({ where: { id: order.id }, data: { status: OrderStatus.INVOICED } });
    await writeAuditEvent(tx, { entityType: "Invoice", entityId: invoice.id, action: "ISSUED", actorId: order.approverId ?? order.salesmanId, afterData: { invoiceNumber, salesOrderId: order.id, totalPaisa: invoice.totalPaisa.toString() } });
    return invoice;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function recordDispatch(invoiceId: string, dispatchNumber: string, actorId: string, dispatchedAt = new Date(), db: PrismaClient = prisma) {
  return db.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId }, include: { lines: { include: { product: { include: { inventoryItem: true } } } }, dispatches: { include: { lines: true } }, salesOrder: true } });
    if (!invoice || invoice.cancelledAt) throw new Error("Active invoice not found");
    const dispatch = await tx.dispatch.create({ data: { dispatchNumber, invoiceId, dispatchedAt } });
    const lines = [];
    for (const invoiceLine of invoice.lines) {
      const item = invoiceLine.product.inventoryItem;
      if (!item) throw new Error(`${invoiceLine.product.name} has no finished-goods inventory item`);
      const already = invoice.dispatches.flatMap((d) => d.lines).filter((l) => l.inventoryItemId === item.id).reduce((sum, l) => sum.add(l.quantityBase), new Prisma.Decimal(0));
      const remaining = invoiceLine.quantity.sub(already);
      if (remaining.lte(0)) continue;
      const line = await tx.dispatchLine.create({ data: { dispatchId: dispatch.id, inventoryItemId: item.id, quantityBase: remaining } });
      await postStockMovementInTransaction(tx, { inventoryItemId: item.id, quantityDeltaBase: remaining.negated().toString(), occurredAt: dispatchedAt, actorId, source: { kind: "DISPATCH", dispatchLineId: line.id } });
      lines.push(line);
    }
    if (!lines.length) throw new Error("Invoice is already fully dispatched");
    const dispatchedNow = await tx.dispatchLine.aggregate({ where: { dispatch: { invoiceId } }, _sum: { quantityBase: true } });
    const expectedPackets = invoice.lines.reduce((sum, line) => sum.add(line.quantity), new Prisma.Decimal(0));
    const dispatchedPackets = dispatchedNow._sum.quantityBase ?? new Prisma.Decimal(0);
    if (dispatchedPackets.gte(expectedPackets)) {
      await tx.salesOrder.update({ where: { id: invoice.salesOrderId }, data: { status: OrderStatus.DISPATCHED } });
    }
    await writeAuditEvent(tx, { entityType: "Dispatch", entityId: dispatch.id, action: "POSTED", actorId, afterData: { dispatchNumber, invoiceId, lines: lines.map((line) => ({ inventoryItemId: line.inventoryItemId, quantityBase: line.quantityBase.toString() })) } });
    return { ...dispatch, lines };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function recordPayment(input: { customerId: string; invoiceId: string; actorId: string; amountPaisa: bigint; receivedAt?: Date; method?: string; reference?: string }, db: PrismaClient = prisma) {
  if (input.amountPaisa <= 0n) throw new Error("Payment must be a positive amount");
  return db.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId }, include: { allocations: true } });
    if (!invoice || invoice.customerId !== input.customerId || invoice.cancelledAt) throw new Error("Active invoice for this customer not found");
    const paid = invoice.allocations.reduce((sum, allocation) => sum + allocation.amountPaisa, 0n);
    const outstanding = invoice.totalPaisa - paid;
    if (input.amountPaisa > outstanding) throw new Error(`Payment exceeds outstanding balance of ${outstanding} paisa`);
    const payment = await tx.payment.create({ data: { customerId: input.customerId, amountPaisa: input.amountPaisa, receivedAt: input.receivedAt, method: input.method, reference: input.reference, allocations: { create: [{ invoiceId: input.invoiceId, amountPaisa: input.amountPaisa }] } }, include: { allocations: true } });
    await writeAuditEvent(tx, { entityType: "Payment", entityId: payment.id, action: "RECORDED", actorId: input.actorId, afterData: { customerId: input.customerId, invoiceId: input.invoiceId, amountPaisa: input.amountPaisa.toString() } });
    return { payment, outstandingPaisa: outstanding - input.amountPaisa };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
