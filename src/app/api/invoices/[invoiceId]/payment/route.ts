import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { apiError, jsonSafe, requireApiUser } from "@/server/api";
import { currencyToPaisa } from "@/server/money";
import { recordPayment } from "@/server/sales/sales";

export async function POST(request: NextRequest, { params }: { params: Promise<{ invoiceId: string }> }) {
  const access = await requireApiUser(Role.ADMIN, Role.OWNER);
  if (!access.user) return access.response;
  const body = await request.json().catch(() => null) as { amountRupees?: unknown; method?: unknown; reference?: unknown } | null;
  if (!body || (body.method !== undefined && typeof body.method !== "string") || (body.reference !== undefined && typeof body.reference !== "string")) return NextResponse.json({ error: "Payment details are invalid." }, { status: 400 });
  try {
    const { invoiceId } = await params;
    const invoice = await import("@/server/db/prisma").then(({ prisma }) => prisma.invoice.findUnique({ where: { id: invoiceId }, select: { customerId: true } }));
    if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    const result = await recordPayment({ customerId: invoice.customerId, invoiceId, actorId: access.user.id, amountPaisa: currencyToPaisa(body.amountRupees), method: typeof body.method === "string" ? body.method.slice(0, 40) : undefined, reference: typeof body.reference === "string" ? body.reference.slice(0, 100) : undefined });
    return NextResponse.json(jsonSafe({ payment: result.payment, outstandingPaisa: result.outstandingPaisa }), { status: 201 });
  } catch (error) {
    return apiError(error, "Payment could not be recorded.");
  }
}
