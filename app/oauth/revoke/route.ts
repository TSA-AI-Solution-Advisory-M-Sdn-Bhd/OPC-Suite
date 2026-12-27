/**
 * RFC 7009 — Token Revocation.
 */
import { NextRequest } from "next/server";
import { createHash } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hashSha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function POST(req: NextRequest) {
  let token: string | null = null;
  let tokenTypeHint: string | null = null;
  const ct = req.headers.get("content-type") ?? "";
  try {
    if (ct.includes("application/x-www-form-urlencoded")) {
      const form = new URLSearchParams(await req.text());
      token = form.get("token");
      tokenTypeHint = form.get("token_type_hint");
    } else if (ct.includes("application/json")) {
      const j = (await req.json()) as Record<string, string>;
      token = j.token ?? null;
      tokenTypeHint = j.token_type_hint ?? null;
    }
  } catch {
    /* ignore */
  }

  if (!token) {
    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const admin = getAdminClient();
  const hash = hashSha256(token);

  const column =
    tokenTypeHint === "refresh_token" ? "refresh_token_hash" : "access_token_hash";

  // Try the hinted column first, then fall back to the other
  await admin.from("oauth_access_tokens").update({ revoked: true }).eq(column, hash);
  if (column === "access_token_hash") {
    await admin.from("oauth_access_tokens").update({ revoked: true }).eq("refresh_token_hash", hash);
  } else {
    await admin.from("oauth_access_tokens").update({ revoked: true }).eq("access_token_hash", hash);
  }

  // RFC 7009: always 200, even if token is unknown
  return new Response("{}", {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    },
  });
}
