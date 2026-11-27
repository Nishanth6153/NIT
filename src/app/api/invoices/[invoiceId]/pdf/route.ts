import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { getApiUser } from "@/server/api";
import { paisaToRupees } from "@/server/money";

export async function GET(_request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Please sign in to download this invoice." }, { status: 401 });
  const { invoiceId } = await params;
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: { customer: true, lines: true, salesOrder: { select: { salesmanId: true, orderNumber: true } } } });
  if (!invoice || invoice.cancelledAt) return NextResponse.json({ error: "Active invoice not found." }, { status: 404 });
  const staff = user.roles.some((role) => ([Role.ADMIN, Role.OWNER, Role.AUDITOR] as Role[]).includes(role));
  if (!staff && !(user.roles.includes(Role.SALESMAN) && invoice.salesOrder.salesmanId === user.id)) return NextResponse.json({ error: "Your role cannot access this invoice." }, { status: 403 });

  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.09, 0.23, 0.19);
  const muted = rgb(0.40, 0.46, 0.43);
  const green = rgb(0.09, 0.24, 0.20);
  const draw = (text: string, x: number, y: number, size = 10, useBold = false, color = ink) => page.drawText(text, { x, y, size, font: useBold ? bold : font, color, maxWidth: 500 });
  page.drawRectangle({ x: 0, y: 742, width: 595.28, height: 100, color: green });
  draw("MALAR FOODS", 42, 795, 20, true, rgb(1, 1, 1));
  draw("TAX INVOICE", 42, 770, 11, true, rgb(0.87, 0.91, 0.87));
  draw(invoice.invoiceNumber, 380, 792, 13, true, rgb(1, 1, 1));
  draw(`Financial year ${invoice.financialYear}`, 380, 772, 9, false, rgb(0.87, 0.91, 0.87));
  draw("BILL TO", 42, 716, 9, true, muted);
  draw(invoice.customer.name, 42, 696, 13, true);
  draw(`Place of supply: ${invoice.placeOfSupply}`, 42, 678, 10);
  draw(`GSTIN: ${invoice.customerGstin || "Not provided"}`, 42, 662, 10);
  draw(`Order: ${invoice.salesOrder.orderNumber}`, 42, 646, 10, false, muted);
  draw(`Issued: ${invoice.issuedAt.toISOString().slice(0, 10)}`, 380, 696, 10);
  const top = 610;
  page.drawRectangle({ x: 42, y: top - 10, width: 511, height: 28, color: rgb(0.93, 0.96, 0.94) });
  draw("DESCRIPTION", 50, top, 9, true); draw("HSN", 310, top, 9, true); draw("QTY", 370, top, 9, true); draw("TAXABLE (INR)", 430, top, 9, true);
  let y = top - 34;
  for (const line of invoice.lines) {
    draw(line.description, 50, y, 9); draw(line.hsnCode, 310, y, 9); draw(line.quantity.toString(), 370, y, 9); draw(paisaToRupees(line.taxablePaisa), 430, y, 9);
    y -= 24;
  }
  y = Math.min(y - 18, 450);
  page.drawLine({ start: { x: 330, y: y + 18 }, end: { x: 553, y: y + 18 }, thickness: 0.7, color: rgb(0.84, 0.88, 0.84) });
  draw("Taxable value", 340, y, 10); draw(`INR ${paisaToRupees(invoice.taxablePaisa)}`, 455, y, 10, true); y -= 20;
  if (invoice.cgstPaisa) { draw("CGST", 340, y, 10); draw(`INR ${paisaToRupees(invoice.cgstPaisa)}`, 455, y, 10); y -= 18; }
  if (invoice.sgstPaisa) { draw("SGST", 340, y, 10); draw(`INR ${paisaToRupees(invoice.sgstPaisa)}`, 455, y, 10); y -= 18; }
  if (invoice.igstPaisa) { draw("IGST", 340, y, 10); draw(`INR ${paisaToRupees(invoice.igstPaisa)}`, 455, y, 10); y -= 18; }
  page.drawRectangle({ x: 330, y: y - 8, width: 223, height: 30, color: green });
  draw("TOTAL", 340, y + 2, 11, true, rgb(1, 1, 1)); draw(`INR ${paisaToRupees(invoice.totalPaisa)}`, 455, y + 2, 11, true, rgb(1, 1, 1));
  draw("This invoice was generated from the Order-to-Audit prototype.", 42, 70, 8, false, muted);
  const bytes = await doc.save();
  return new NextResponse(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${invoice.invoiceNumber.replaceAll("/", "-")}.pdf"`, "cache-control": "private, no-store" } });
}
