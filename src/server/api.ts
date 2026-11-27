import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { getSessionUserId, sessionCookie } from "@/server/auth/session";

export type ApiUser = { id: string; name: string; roles: Role[] };

export async function getApiUser(): Promise<ApiUser | null> {
  const token = (await cookies()).get(sessionCookie)?.value;
  const id = getSessionUserId(token);
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id }, include: { roles: true } });
  if (!user?.active) return null;
  return { id: user.id, name: user.name, roles: user.roles.map(({ role }) => role) };
}

export async function requireApiUser(...allowed: Role[]) {
  const user = await getApiUser();
  if (!user) return { user: null, response: NextResponse.json({ error: "Please sign in to continue." }, { status: 401 }) };
  if (allowed.length && !user.roles.some((role) => allowed.includes(role))) {
    return { user: null, response: NextResponse.json({ error: "Your role does not have permission for this action." }, { status: 403 }) };
  }
  return { user, response: null };
}

export function jsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value && typeof value === "object") {
    if ("toFixed" in value && typeof value.toFixed === "function" && value.constructor?.name === "Decimal") return value.toString();
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, jsonSafe(entry)]));
  }
  return value;
}

export function apiError(error: unknown, fallback = "The request could not be completed.") {
  const message = error instanceof Error ? error.message : fallback;
  const status = /not found|unavailable/i.test(message) ? 404 : /only .* can|insufficient|already|must|required|invalid|positive|cannot/i.test(message) ? 409 : 400;
  return NextResponse.json({ error: message || fallback }, { status });
}
