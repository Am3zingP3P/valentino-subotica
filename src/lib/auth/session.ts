/**
 * Stateless admin sessions: HS256 JWT (jose) in an httpOnly, Secure, SameSite=Lax cookie, signed with
 * AUTH_SECRET. The token carries the user id + session_version; every request re-reads the user so a
 * deactivated account, a role change or "log out everywhere" (session_version bump) takes effect at once.
 */
import { SignJWT, jwtVerify } from "jose";
import { getServerSecret } from "@/lib/booking/security";
import type { Db } from "@/lib/db/sql";
import { isDemoConfig } from "@/lib/db/config";

export const SESSION_COOKIE = "vlt_admin";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const ISSUER = "valentino-admin";

/** Fixed, clearly-named fallback used ONLY in demo mode (in-memory fake data, no DATABASE_URL). */
const DEMO_SESSION_SECRET = "valentino-demo-mode-not-for-production:session";
let warnedDemoKey = false;

export type SecretState = { ok: true; key: Uint8Array } | { ok: false; reason: "missing_auth_secret" };

/**
 * AUTH_SECRET is required in production. In development a DB-stored random secret is used as a fallback.
 * In demo mode the fallback is the fixed demo token secret (identical on every instance), so a demo session
 * stays valid when the next request lands on another serverless instance. Demo data is fake and in memory.
 */
export async function sessionKey(db: Db): Promise<SecretState> {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return { ok: true, key: new TextEncoder().encode(secret) };
  const production = Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production";
  if (production && !isDemoConfig()) return { ok: false, reason: "missing_auth_secret" };
  if (isDemoConfig()) {
    if (!warnedDemoKey) {
      warnedDemoKey = true;
      console.warn("[auth] demo mode: AUTH_SECRET not set — using the fixed demo session secret (never used with a real DATABASE_URL).");
    }
    return { ok: true, key: new TextEncoder().encode(DEMO_SESSION_SECRET) };
  }
  return { ok: true, key: new TextEncoder().encode("dev-session:" + (await getServerSecret(db))) };
}

export async function signSession(key: Uint8Array, payload: { sub: string; sv: number }): Promise<string> {
  return new SignJWT({ sv: payload.sv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key);
}

export async function verifySession(key: Uint8Array, token: string): Promise<{ sub: string; sv: number } | null> {
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"], issuer: ISSUER });
    if (typeof payload.sub !== "string" || typeof payload.sv !== "number") return null;
    return { sub: payload.sub, sv: payload.sv };
  } catch {
    return null;
  }
}

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
