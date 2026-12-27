"use server";

import { randomBytes, createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";

interface Params {
  clientId: string;
  redirectUri: string;
  state: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  resource: string;
}

const AUTH_CODE_TTL_MS = 60_000 * 5; // 5 minutes — well under the 10-minute spec maximum

/**
 * A redirect_uri is only trusted after it matches a URI registered for the
 * client. Server actions are public POST endpoints, so without this check
 * `denyAuthorization` (and the unauthenticated branch of
 * `approveAuthorization`) would be an open redirect: anyone could point a
 * victim at our origin and bounce them to an arbitrary site.
 */
async function isRegisteredRedirect(clientId: string, redirectUri: string): Promise<boolean> {
  if (!clientId || !redirectUri) return false;
  const admin = getAdminClient();
  const { data: client } = await admin
    .from("oauth_clients")
    .select("client_id, redirect_uris")
    .eq("client_id", clientId)
    .maybeSingle();
  return Boolean(client?.redirect_uris?.includes(redirectUri));
}

export async function approveAuthorization(params: Params): Promise<{ redirectTo: string } | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    if (await isRegisteredRedirect(params.clientId, params.redirectUri)) {
      return { redirectTo: appendError(params.redirectUri, "access_denied", "User not authenticated", params.state) };
    }
    return null;
  }

  // Re-validate the client to prevent tampering between page render and submit.
  const admin = getAdminClient();
  const { data: client } = await admin
    .from("oauth_clients")
    .select("client_id, redirect_uris")
    .eq("client_id", params.clientId)
    .maybeSingle();

  if (!client || !client.redirect_uris.includes(params.redirectUri)) {
    // Never echo an unregistered redirect_uri back to the caller.
    return null;
  }

  const code = `mcp_code_${randomBytes(24).toString("hex")}`;
  const codeHash = createHash("sha256").update(code).digest("hex");

  const { error } = await admin.from("oauth_authorization_codes").insert({
    code_hash: codeHash,
    client_id: params.clientId,
    user_id: user.id,
    redirect_uri: params.redirectUri,
    scope: params.scope || null,
    code_challenge: params.codeChallenge,
    code_challenge_method: params.codeChallengeMethod || "S256",
    resource: params.resource || null,
    expires_at: new Date(Date.now() + AUTH_CODE_TTL_MS).toISOString(),
  });

  if (error) {
    return { redirectTo: appendError(params.redirectUri, "server_error", error.message, params.state) };
  }

  const url = new URL(params.redirectUri);
  url.searchParams.set("code", code);
  if (params.state) url.searchParams.set("state", params.state);
  return { redirectTo: url.toString() };
}

export async function denyAuthorization(params: Params): Promise<{ redirectTo: string } | null> {
  if (!(await isRegisteredRedirect(params.clientId, params.redirectUri))) {
    return null;
  }
  return {
    redirectTo: appendError(params.redirectUri, "access_denied", "User denied the request", params.state),
  };
}

function appendError(redirectUri: string, error: string, description: string, state: string): string {
  try {
    const url = new URL(redirectUri);
    url.searchParams.set("error", error);
    url.searchParams.set("error_description", description);
    if (state) url.searchParams.set("state", state);
    return url.toString();
  } catch {
    // The caller must have validated the URI already; if it cannot be parsed,
    // fall back to the app root rather than echoing arbitrary input.
    return "/";
  }
}
