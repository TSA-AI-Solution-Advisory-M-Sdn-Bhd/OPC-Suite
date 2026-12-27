import { SignJWT } from "jose";

/**
 * Mints a short-lived Supabase-compatible user JWT signed with SUPABASE_JWT_SECRET.
 *
 * Used for Personal API Token (PAT) authentication: after validating a PAT against
 * the api_tokens table, we mint a user JWT so downstream Supabase clients honor RLS
 * as if the user were signed in via cookies.
 */
export async function signSupabaseUserJWT(
  userId: string,
  opts: { ttlSeconds?: number; email?: string } = {}
): Promise<string> {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret) {
    throw new Error(
      "SUPABASE_JWT_SECRET is not configured. Required for PAT authentication."
    );
  }

  const ttl = opts.ttlSeconds ?? 60 * 10; // 10 minutes — just enough for one request lifecycle
  const now = Math.floor(Date.now() / 1000);

  const key = new TextEncoder().encode(secret);

  const payload: Record<string, unknown> = {
    sub: userId,
    role: "authenticated",
    aud: "authenticated",
    iat: now,
    exp: now + ttl,
  };
  if (opts.email) payload.email = opts.email;

  return await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .sign(key);
}
