import { NextRequest } from "next/server";

/**
 * Resolve the public base URL for the running OPC instance.
 *
 * Priority order:
 *   1. NEXT_PUBLIC_APP_URL — explicit prod/staging override
 *   2. x-forwarded-* headers — works behind Vercel/CF proxies
 *   3. host header — local dev fallback
 *
 * The result never has a trailing slash so callers can safely append paths.
 */
export function resolveBaseUrl(req: NextRequest): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit && explicit.startsWith("http")) return explicit.replace(/\/$/, "");

  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  return `${proto}://${host}`;
}
