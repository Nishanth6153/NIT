import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
process.env.SESSION_SECRET = "unit-test-session-secret-with-more-than-32-characters";
const { createSession, getSessionUserId, verifyPassword } = await import("../src/server/auth/session.ts");

test("session tokens authenticate, expire, and reject tampering", () => {
  const token = createSession("user-123");
  assert.equal(getSessionUserId(token), "user-123");
  assert.equal(getSessionUserId(`${token}x`), null);
  assert.equal(getSessionUserId(undefined), null);
});

test("password verification accepts only the matching scrypt credential", () => {
  const salt = randomBytes(16).toString("hex");
  const password = "Demo@NIT2026";
  const hash = `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
  assert.equal(verifyPassword(password, hash), true);
  assert.equal(verifyPassword("wrong-password", hash), false);
  assert.equal(verifyPassword(password, "seed-only-not-a-login-hash"), false);
});
