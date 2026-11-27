import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { getSessionUserId, sessionCookie } from "@/server/auth/session";
import { submitSalesOrder } from "@/server/sales/sales";

export async function POST(request: Request) {
  const token = (await cookies()).get(sessionCookie)?.value;
  const userId = getSessionUserId(token);
  if (!userId) return NextResponse.json({ error: "Sign in to sync this order." }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { roles: true } });
  if (!user?.active || !user.roles.some((entry) => entry.role === "SALESMAN")) return NextResponse.json({ error: "A salesman account is required." }, { status: 403 });
  const body = await request.json().catch(() => null) as { id?: unknown; customerCode?: unknown; items?: unknown } | null;
  if (!body || typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.customerCode !== "string" || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
    return NextResponse.json({ error: "Order data is invalid." }, { status: 400 });
  }
  const items = body.items as unknown[];
  if (items.some((item) => !item || typeof item !== "object" || !("productSku" in item) || !("quantity" in item) || typeof item.productSku !== "string" || !Number.isSafeInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 100000)) {
    return NextResponse.json({ error: "Order line data is invalid." }, { status: 400 });
  }
  const orderItems = items as Array<{ productSku: string; quantity: number }>;
  if (new Set(orderItems.map((item) => item.productSku)).size !== orderItems.length) return NextResponse.json({ error: "Combine duplicate products into one line." }, { status: 400 });
  const customer = await prisma.customer.findUnique({ where: { code: body.customerCode } });
  if (!customer?.active) return NextResponse.json({ error: "Customer is unavailable." }, { status: 404 });
  const products = await prisma.product.findMany({ where: { sku: { in: orderItems.map((item) => item.productSku) }, active: true } });
  if (products.length !== orderItems.length) return NextResponse.json({ error: "A product is unavailable." }, { status: 404 });
  const orderNumber = `OFF-${body.id.replaceAll("-", "").toUpperCase()}`;
  const previous = await prisma.salesOrder.findUnique({ where: { orderNumber } });
  if (previous) {
    if (previous.salesmanId !== user.id) return NextResponse.json({ error: "Order reference already used." }, { status: 409 });
    return NextResponse.json({ orderId: previous.id, orderNumber, status: previous.status }, { status: 200 });
  }
  const order = await submitSalesOrder({ orderNumber, customerId: customer.id, salesmanId: user.id, lines: orderItems.map((item) => ({ productId: products.find((product) => product.sku === item.productSku)!.id, quantity: item.quantity })) });
  return NextResponse.json({ orderId: order.id, orderNumber, status: order.status }, { status: 201 });
}
