import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { apiError, jsonSafe, requireApiUser } from "@/server/api";
import { recordDispatch } from "@/server/sales/sales";

export async function POST(_request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  const access = await requireApiUser(Role.ADMIN, Role.OWNER);
  if (!access.user) return access.response;
  try {
    const { invoiceId } = await params;
    const dispatch = await recordDispatch(invoiceId, `DSP-${crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`, access.user.id);
    return NextResponse.json(jsonSafe({ dispatchId: dispatch.id, lines: dispatch.lines }), { status: 201 });
  } catch (error) {
    return apiError(error, "Dispatch could not be recorded.");
  }
}
