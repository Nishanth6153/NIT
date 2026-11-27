import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
const name = "nit_session";
const maxAge = 43200;
function secret() { const value = process.env.SESSION_SECRET; if (!value || value.length < 32) throw new Error("SESSION_SECRET must be a random string with at least 32 characters"); return value; }
export function verifyPassword(password: string, encoded: string): boolean {
  const [scheme, salt, digest] = encoded.split(":");
  if (scheme !== "scrypt" || !salt || !digest) return false;
  try { const expected = Buffer.from(digest, "hex"); const actual = scryptSync(password, salt, expected.length); return expected.length > 0 && timingSafeEqual(actual, expected); } catch { return false; }
}
export function createSession(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + maxAge })).toString("base64url");
  const signature = createHmac("sha256", secret()).update(payload).digest("base64url"); return `${payload}.${signature}`;
}
export function getSessionUserId(token?: string): string | null {
  if (!token || token.length > 2048) return null; const [payload, signature, extra] = token.split("."); if (!payload || !signature || extra) return null;
  const expected = createHmac("sha256", secret()).update(payload).digest(); let received: Buffer;
  try { received = Buffer.from(signature, "base64url"); } catch { return null; }
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  try { const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub?: unknown; exp?: unknown }; return typeof session.sub === "string" && typeof session.exp === "number" && session.exp > Date.now() / 1000 ? session.sub : null; } catch { return null; }
}
export const sessionCookie = name;
export const sessionDuration = maxAge;
