/**
 * OAuth 2.1 authorization endpoint (consent UI).
 *
 * MCP clients (Claude Desktop, Codex Desktop, ChatGPT Desktop, Cursor) redirect
 * the user's browser here with response_type=code + PKCE parameters. We:
 *
 *   1. Validate the client + redirect_uri.
 *   2. Require an authenticated OPC session — bounce to /login otherwise.
 *   3. Show a consent screen explaining what the agent will be able to do.
 *   4. On approval, mint a short-lived authorization_code and redirect back
 *      to the agent's redirect_uri with `?code=…&state=…`.
 */
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { parseRequestedScopes, describeScope } from "@/lib/oauth/scopes";
import { ConsentForm } from "./consent-form";

interface ClientRecord {
  client_id: string;
  client_name: string | null;
  redirect_uris: string[];
  client_uri: string | null;
  logo_uri: string | null;
  policy_uri: string | null;
  tos_uri: string | null;
}

interface SearchParams {
  response_type?: string;
  client_id?: string;
  redirect_uri?: string;
  state?: string;
  scope?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  resource?: string;
}

function errorPage(title: string, detail: string) {
  return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-slate-50">
      <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-red-700 mb-2">{title}</h1>
        <p className="text-sm text-slate-600">{detail}</p>
      </div>
    </main>
  );
}

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  // ── Validate request parameters ──────────────────────────────────
  if (params.response_type !== "code") {
    return errorPage(
      "Unsupported response_type",
      `Only "code" is supported. Got: ${params.response_type ?? "(none)"}.`
    );
  }
  if (!params.client_id) return errorPage("Missing client_id", "client_id is required.");
  if (!params.redirect_uri) return errorPage("Missing redirect_uri", "redirect_uri is required.");
  if (!params.code_challenge) {
    return errorPage(
      "PKCE required",
      "OPC enforces OAuth 2.1 — every request must include a code_challenge."
    );
  }
  if (params.code_challenge_method && params.code_challenge_method !== "S256") {
    return errorPage(
      "Unsupported code_challenge_method",
      "Only S256 is supported."
    );
  }

  const admin = getAdminClient();
  const { data: clientRow } = await admin
    .from("oauth_clients")
    .select("client_id, client_name, redirect_uris, client_uri, logo_uri, policy_uri, tos_uri")
    .eq("client_id", params.client_id)
    .maybeSingle<ClientRecord>();

  if (!clientRow) {
    return errorPage(
      "Unknown client",
      "This client_id is not registered. Re-add the connector in your AI app to register again."
    );
  }
  if (!clientRow.redirect_uris.includes(params.redirect_uri)) {
    return errorPage(
      "redirect_uri mismatch",
      "The supplied redirect_uri does not match any URI registered for this client."
    );
  }

  // ── Require an active OPC user session ───────────────────────────
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const returnTo = `/oauth/authorize?${new URLSearchParams(params as Record<string, string>).toString()}`;
    redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  const requestedScopes = parseRequestedScopes(params.scope);

  // Render consent UI
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10 bg-slate-50">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
        <header className="space-y-2">
          {clientRow.logo_uri ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={clientRow.logo_uri}
              alt=""
              className="h-10 w-10 rounded-lg border border-slate-200"
            />
          ) : (
            <div className="h-10 w-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
              {(clientRow.client_name ?? "?").charAt(0).toUpperCase()}
            </div>
          )}
          <h1 className="text-lg font-semibold text-slate-900">
            Connect <span className="text-indigo-600">{clientRow.client_name ?? "this AI app"}</span> to OPC?
          </h1>
          <p className="text-sm text-slate-500">
            Signed in as <strong>{user!.email ?? user!.id}</strong>.
          </p>
        </header>

        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Permissions requested
          </p>
          <ul className="space-y-1 text-sm">
            {requestedScopes.map((scope) => {
              const d = describeScope(scope);
              return (
                <li key={scope} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-1.5">
                  <span className="text-slate-700">{d.resource}</span>
                  <span className="text-[11px] uppercase font-medium text-indigo-700 bg-indigo-50 rounded px-1.5 py-0.5">
                    {d.permission}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {(clientRow.policy_uri || clientRow.tos_uri || clientRow.client_uri) && (
          <section className="text-xs text-slate-500 space-x-2">
            {clientRow.client_uri && (
              <a className="underline" href={clientRow.client_uri} target="_blank" rel="noopener noreferrer">
                Website
              </a>
            )}
            {clientRow.policy_uri && (
              <a className="underline" href={clientRow.policy_uri} target="_blank" rel="noopener noreferrer">
                Privacy
              </a>
            )}
            {clientRow.tos_uri && (
              <a className="underline" href={clientRow.tos_uri} target="_blank" rel="noopener noreferrer">
                Terms
              </a>
            )}
          </section>
        )}

        <ConsentForm
          clientId={params.client_id!}
          redirectUri={params.redirect_uri!}
          state={params.state ?? ""}
          scope={requestedScopes.join(" ")}
          codeChallenge={params.code_challenge!}
          codeChallengeMethod={params.code_challenge_method ?? "S256"}
          resource={params.resource ?? ""}
        />

        <p className="text-[11px] text-slate-400 text-center">
          You can revoke this access anytime in <a className="underline" href="/dashboard/settings/developer">Settings → Developer</a>.
        </p>
      </div>
    </main>
  );
}
