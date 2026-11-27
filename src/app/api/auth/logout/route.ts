import { NextResponse } from "next/server";
import { sessionCookie } from "@/server/auth/session";
export async function POST() { const response = NextResponse.json({ ok: true }); response.cookies.set(sessionCookie, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 }); return response; }
