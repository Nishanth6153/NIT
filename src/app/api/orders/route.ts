import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { apiError, jsonSafe, requireApiUser } from "@/server/api";
import { submitSalesOrder } from "@/server/sales/sales";

export async function GET() {
  const access = await requireApiUser(Role.SALESMAN, Role.ADMIN, Role.OWNER, Role.AUDITOR);
  if (!access.user) return access.response;
  const salesmanOnly = access.user.roles.includes(Role.SALESMAN) && !access.user.roles.some((role) => ([Role.ADMIN, Role.OWNER, Role.AUDITOR] as Role[]).includes(role));
  const orders = await prisma.salesOrder.findMany({
    where: salesmanOnly ? { salesmanId: access.user.id } : {},
    orderBy: { submittedAt: "desc" }, take: 100,
    include: { customer: true, salesman: { select: { name: true } }, lines: { include: { product: true } }, invoice: { include: { lines: true, allocations: true, dispatches: { include: { lines: true } } } } },
  });
  return NextResponse.json(jsonSafe({ orders }));
}

export async function POST(request: NextRequest) {
  const access = await requireApiUser(Role.SALESMAN);
  if (!access.user) return access.response;
  const body = await request.json().catch(() => null) as { id?: unknown; customerCode?: unknown; items?: unknown } | null;
  if (!body || typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.customerCode !== "string" || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
    return NextResponse.json({ error: "Order data is invalid." }, { status: 400 });
  }
  const items = body.items as unknown[];
  if (items.some((item) => !item || typeof item !== "object" || !("productSku" in item) || !("quantity" in item) || typeof item.productSku !== "string" || !Number.isSafeInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 100000)) {
    return NextResponse.json({ error: "Order lines need a product and a positive whole packet quantity." }, { status: 400 });
  }
  const orderItems = items as Array<{ productSku: string; quantity: number }>;
  if (new Set(orderItems.map((item) => item.productSku)).size !== orderItems.length) return NextResponse.json({ error: "Combine duplicate products into one line." }, { status: 400 });
  try {
    const customer = await prisma.customer.findUnique({ where: { code: body.customerCode } });
    if (!customer?.active) return NextResponse.json({ error: "Customer is unavailable." }, { status: 404 });
    const products = await prisma.product.findMany({ where: { sku: { in: orderItems.map((item) => item.productSku) }, active: true } });
    if (products.length !== orderItems.length) return NextResponse.json({ error: "A product is unavailable." }, { status: 404 });
    const orderNumber = `OFF-${body.id.replaceAll("-", "").toUpperCase()}`;
    const previous = await prisma.salesOrder.findUnique({ where: { orderNumber }, include: { lines: { include: { product: true } } } });
    if (previous) {
      if (previous.salesmanId !== access.user.id) return NextResponse.json({ error: "Order reference already used." }, { status: 409 });
      const sameRequest = previous.customerId === customer.id && previous.lines.length === orderItems.length && orderItems.every((item) => previous.lines.some((line) => line.product.sku === item.productSku && Number(line.quantity) === item.quantity));
      if (!sameRequest) return NextResponse.json({ error: "This offline order reference was already used for different order details." }, { status: 409 });
      return NextResponse.json(jsonSafe({ orderId: previous.id, orderNumber, status: previous.status }), { status: 200 });
    }
    const order = await submitSalesOrder({ orderNumber, customerId: customer.id, salesmanId: access.user.id, lines: orderItems.map((item) => ({ productId: products.find((product) => product.sku === item.productSku)!.id, quantity: item.quantity })) });
    return NextResponse.json(jsonSafe({ orderId: order.id, orderNumber, status: order.status }), { status: 201 });
  } catch (error) {
    return apiError(error, "Order submission failed.");
  }
}
