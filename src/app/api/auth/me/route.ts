import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { getSessionUserId, sessionCookie } from "@/server/auth/session";
export async function GET() {
  const id = getSessionUserId((await cookies()).get(sessionCookie)?.value);
  if (!id) return NextResponse.json({ user: null }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id }, include: { roles: true } });
  if (!user?.active) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({ user: { id: user.id, name: user.name, roles: user.roles.map((role) => role.role) } });
}
