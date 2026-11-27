import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { createSession, sessionCookie, sessionDuration, verifyPassword } from "@/server/auth/session";
export async function POST(request: Request) {
  const data = await request.json().catch(() => null) as { email?: unknown; password?: unknown } | null;
  if (!data || typeof data.email !== "string" || typeof data.password !== "string" || data.email.length > 254 || data.password.length > 256) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { email: data.email.trim().toLowerCase() }, include: { roles: true } });
  if (!user?.active || !verifyPassword(data.password, user.passwordHash)) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  const response = NextResponse.json({ user: { id: user.id, name: user.name, roles: user.roles.map((role) => role.role) } });
  response.cookies.set(sessionCookie, createSession(user.id), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: sessionDuration }); return response;
}
