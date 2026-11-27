import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { apiError, jsonSafe, requireApiUser } from "@/server/api";
import { issueInvoice } from "@/server/sales/sales";

export async function POST(_request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const access = await requireApiUser(Role.ADMIN, Role.OWNER);
  if (!access.user) return access.response;
  try {
    const { orderId } = await params;
    const invoice = await issueInvoice(orderId);
    return NextResponse.json(jsonSafe({ invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, totalPaisa: invoice.totalPaisa, pdfUrl: `/api/invoices/${invoice.id}/pdf` }), { status: 201 });
  } catch (error) {
    return apiError(error, "Invoice could not be issued.");
  }
}
