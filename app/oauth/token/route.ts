/**
 * RFC 6749 §3.2 + RFC 7636 — Token endpoint.
 *
 * Accepts:
 *   • grant_type=authorization_code  → exchange code + PKCE verifier for access+refresh tokens
 *   • grant_type=refresh_token       → rotate the refresh token, issue a new access token
 *
 * Authentication:
 *   • PKCE-only clients (token_endpoint_auth_method = "none") must present
 *     `code_verifier`.
 *   • Confidential clients must present client_secret via Basic auth header
 *     or `client_secret` form field, depending on registration.
 */
import { NextRequest } from "next/server";
import { randomBytes, createHash, timingSafeEqual } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_TOKEN_TTL_SEC = 60 * 60 * 24;          // 24h
const REFRESH_TOKEN_TTL_SEC = 60 * 60 * 24 * 30;    // 30d

interface ClientRow {
  client_id: string;
  client_secret_hash: string | null;
  redirect_uris: string[];
  token_endpoint_auth_method: string;
  grant_types: string[];
}

interface AuthCodeRow {
  id: string;
  code_hash: string;
  client_id: string;
  user_id: string;
  redirect_uri: string;
  scope: string | null;
  code_challenge: string;
  code_challenge_method: string;
  resource: string | null;
  expires_at: string;
  used_at: string | null;
}

interface AccessTokenRow {
  id: string;
  client_id: string;
  user_id: string;
  scope: string;
  resource: string | null;
  refresh_token_hash: string | null;
  refresh_token_expires_at: string | null;
  revoked: boolean;
}

function err(error: string, description: string, status = 400) {
  return new Response(JSON.stringify({ error, error_description: description }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function hashSha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function pkceVerifierMatches(verifier: string, challenge: string, method: string): boolean {
  if (method !== "S256") return false;
  // RFC 7636: BASE64URL(SHA256(verifier)) — no padding, URL-safe
  const sha = createHash("sha256").update(verifier).digest();
  const computed = sha
    .toString("base64")
    .replace(/=+$/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return computed === challenge;
}

async function readForm(req: NextRequest): Promise<URLSearchParams> {
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("application/x-www-form-urlencoded")) {
    return new URLSearchParams(await req.text());
  }
  if (ct.includes("application/json")) {
    const j = (await req.json()) as Record<string, string>;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(j)) params.set(k, String(v));
    return params;
  }
  return new URLSearchParams(await req.text());
}

function extractClientCredentials(req: NextRequest, form: URLSearchParams): {
  clientId: string | null;
  clientSecret: string | null;
} {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("basic ")) {
    try {
      const decoded = Buffer.from(auth.slice(6).trim(), "base64").toString("utf8");
      const idx = decoded.indexOf(":");
      if (idx >= 0) {
        return { clientId: decoded.slice(0, idx), clientSecret: decoded.slice(idx + 1) };
      }
    } catch {
      /* fall through */
    }
  }
  return {
    clientId: form.get("client_id"),
    clientSecret: form.get("client_secret"),
  };
}

async function authenticateClient(
  req: NextRequest,
  form: URLSearchParams
): Promise<{ row: ClientRow } | { error: Response }> {
  const { clientId, clientSecret } = extractClientCredentials(req, form);
  if (!clientId) return { error: err("invalid_client", "client_id is required.", 401) };

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("oauth_clients")
    .select("client_id, client_secret_hash, redirect_uris, token_endpoint_auth_method, grant_types")
    .eq("client_id", clientId)
    .maybeSingle<ClientRow>();

  if (error || !data) {
    return { error: err("invalid_client", "Unknown client_id.", 401) };
  }

  if (data.token_endpoint_auth_method === "none") {
    return { row: data };
  }

  if (!clientSecret) {
    return { error: err("invalid_client", "client_secret is required for this client.", 401) };
  }

  const presented = hashSha256(clientSecret);
  if (!data.client_secret_hash || !safeEqual(presented, data.client_secret_hash)) {
    return { error: err("invalid_client", "client_secret does not match.", 401) };
  }
  return { row: data };
}

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const grantType = form.get("grant_type");

  const auth = await authenticateClient(req, form);
  if ("error" in auth) return auth.error;
  const client = auth.row;

  if (grantType === "authorization_code") {
    return handleAuthCodeGrant(client, form);
  }
  if (grantType === "refresh_token") {
    return handleRefreshGrant(client, form);
  }
  return err("unsupported_grant_type", `Unsupported grant_type: ${grantType ?? "(none)"}`, 400);
}

async function handleAuthCodeGrant(client: ClientRow, form: URLSearchParams) {
  if (!client.grant_types.includes("authorization_code")) {
    return err("unauthorized_client", "Client cannot use authorization_code grant.", 400);
  }

  const code = form.get("code");
  const redirectUri = form.get("redirect_uri");
  const codeVerifier = form.get("code_verifier");

  if (!code) return err("invalid_request", "code is required.");
  if (!redirectUri) return err("invalid_request", "redirect_uri is required.");
  if (!codeVerifier) return err("invalid_grant", "code_verifier is required (PKCE).");

  const admin = getAdminClient();
  const codeHash = hashSha256(code);

  const { data: row } = await admin
    .from("oauth_authorization_codes")
    .select("*")
    .eq("code_hash", codeHash)
    .maybeSingle<AuthCodeRow>();

  if (!row) return err("invalid_grant", "Authorization code is invalid.");
  if (row.client_id !== client.client_id) {
    return err("invalid_grant", "Code was issued to a different client.");
  }
  if (row.redirect_uri !== redirectUri) {
    return err("invalid_grant", "redirect_uri does not match the authorization request.");
  }
  if (row.used_at) {
    // Replay: revoke any tokens we issued from this code (defence in depth)
    await admin.from("oauth_access_tokens").update({ revoked: true }).eq("client_id", client.client_id).eq("user_id", row.user_id);
    return err("invalid_grant", "Authorization code already used.");
  }
  if (new Date(row.expires_at) < new Date()) {
    return err("invalid_grant", "Authorization code expired.");
  }
  if (!pkceVerifierMatches(codeVerifier, row.code_challenge, row.code_challenge_method)) {
    return err("invalid_grant", "PKCE verifier does not match.");
  }

  // Mark the code consumed
  await admin
    .from("oauth_authorization_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", row.id);

  return issueTokens({
    clientId: client.client_id,
    userId: row.user_id,
    scope: row.scope ?? "all",
    resource: row.resource,
  });
}

async function handleRefreshGrant(client: ClientRow, form: URLSearchParams) {
  if (!client.grant_types.includes("refresh_token")) {
    return err("unauthorized_client", "Client cannot use refresh_token grant.", 400);
  }
  const refreshToken = form.get("refresh_token");
  if (!refreshToken) return err("invalid_request", "refresh_token is required.");

  const admin = getAdminClient();
  const refreshHash = hashSha256(refreshToken);

  const { data: row } = await admin
    .from("oauth_access_tokens")
    .select("id, client_id, user_id, scope, resource, refresh_token_hash, refresh_token_expires_at, revoked")
    .eq("refresh_token_hash", refreshHash)
    .maybeSingle<AccessTokenRow>();

  if (!row || row.revoked) return err("invalid_grant", "refresh_token is invalid or revoked.");
  if (row.client_id !== client.client_id) {
    return err("invalid_grant", "refresh_token does not belong to this client.");
  }
  if (row.refresh_token_expires_at && new Date(row.refresh_token_expires_at) < new Date()) {
    return err("invalid_grant", "refresh_token expired.");
  }

  // Rotate: revoke the row and issue fresh tokens
  await admin.from("oauth_access_tokens").update({ revoked: true }).eq("id", row.id);

  return issueTokens({
    clientId: client.client_id,
    userId: row.user_id,
    scope: row.scope,
    resource: row.resource,
  });
}

async function issueTokens(args: {
  clientId: string;
  userId: string;
  scope: string;
  resource: string | null;
}): Promise<Response> {
  const accessToken = `opc_oat_${randomBytes(32).toString("hex")}`;
  const refreshToken = `opc_ort_${randomBytes(32).toString("hex")}`;
  const accessTokenHash = hashSha256(accessToken);
  const refreshTokenHash = hashSha256(refreshToken);

  const accessExpiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_SEC * 1000).toISOString();
  const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000).toISOString();

  const admin = getAdminClient();
  const { error } = await admin.from("oauth_access_tokens").insert({
    access_token_hash: accessTokenHash,
    refresh_token_hash: refreshTokenHash,
    client_id: args.clientId,
    user_id: args.userId,
    scope: args.scope,
    resource: args.resource,
    access_token_expires_at: accessExpiresAt,
    refresh_token_expires_at: refreshExpiresAt,
  });

  if (error) {
    return err("server_error", error.message, 500);
  }

  return new Response(
    JSON.stringify({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_TTL_SEC,
      refresh_token: refreshToken,
      scope: args.scope,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        Pragma: "no-cache",
      },
    }
  );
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
