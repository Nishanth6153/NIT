import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { apiError, requireApiUser } from "@/server/api";
import { currencyToPaisa } from "@/server/money";
import { approveSalesOrder, rejectSalesOrder } from "@/server/sales/sales";

export async function POST(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const access = await requireApiUser(Role.ADMIN, Role.OWNER);
  if (!access.user) return access.response;
  const { orderId } = await params;
  const body = await request.json().catch(() => null) as { action?: unknown; reason?: unknown; adjustments?: unknown } | null;
  if (!body || !["approve", "reject"].includes(String(body.action))) return NextResponse.json({ error: "Choose approve or reject." }, { status: 400 });
  try {
    if (body.action === "reject") {
      if (typeof body.reason !== "string" || !body.reason.trim()) return NextResponse.json({ error: "A reason is required when rejecting an order." }, { status: 400 });
      const order = await rejectSalesOrder(orderId, access.user.id, body.reason.trim());
      return NextResponse.json({ orderId: order.id, status: order.status });
    }
    if (body.adjustments !== undefined && !Array.isArray(body.adjustments)) return NextResponse.json({ error: "Order adjustments must be a list." }, { status: 400 });
    const adjustments = ((body.adjustments ?? []) as Array<{ lineId?: unknown; quantity?: unknown; unitPriceRupees?: unknown }>).map((edit) => {
      if (typeof edit.lineId !== "string" || !Number.isSafeInteger(edit.quantity) || Number(edit.quantity) <= 0) throw new Error("Adjusted line and whole packet quantity are required.");
      return { lineId: edit.lineId, quantity: Number(edit.quantity), unitPricePaisa: currencyToPaisa(edit.unitPriceRupees) };
    });
    const order = await approveSalesOrder(orderId, access.user.id, adjustments);
    return NextResponse.json({ orderId: order.id, status: order.status });
  } catch (error) {
    return apiError(error, "Order review failed.");
  }
}
