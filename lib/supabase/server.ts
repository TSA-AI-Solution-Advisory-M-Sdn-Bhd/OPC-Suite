import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import type { Database } from "@/types/database";
import { isPAT, validatePAT, type PATOwner } from "@/lib/auth/pat";
import { signSupabaseUserJWT } from "@/lib/auth/supabase-jwt";

/**
 * Validates any PAT on the current request and mints a short-lived Supabase
 * user JWT for it. Deduped per request via React cache().
 */
const resolvePatAuth = cache(
  async (): Promise<{ owner: PATOwner; jwt: string } | null> => {
    let authHeader = "";
    try {
      const h = await headers();
      authHeader = h.get("authorization") ?? "";
    } catch {
      return null; // not a request-scoped call
    }

    if (!authHeader.toLowerCase().startsWith("bearer ")) return null;
    const token = authHeader.slice(7).trim();
    if (!isPAT(token)) return null;

    const owner = await validatePAT(token);
    if (!owner) return null;

    let jwt: string;
    try {
      jwt = await signSupabaseUserJWT(owner.userId, {
        email: owner.email ?? undefined,
      });
    } catch (err) {
      console.error("[supabase/server] failed to sign user JWT for PAT:", err);
      return null;
    }

    return { owner, jwt };
  }
);

/**
 * Returns a Supabase client scoped to the current request.
 *
 *  - Browser/session requests: cookie-backed SSR client (existing behaviour).
 *  - Personal API Token (opc_pat_…): validates the PAT, mints a short-lived
 *    user JWT, and returns a client whose PostgREST calls run under that
 *    user's RLS context. `supabase.auth.getUser()` is overridden to return
 *    the verified PAT owner without a network round-trip.
 */
export async function createClient(): Promise<SupabaseClient<Database>> {
  const cookieStore = await cookies();
  const pat = await resolvePatAuth();

  if (pat) {
    const client = createSupabaseJsClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
      {
        global: {
          headers: { Authorization: `Bearer ${pat.jwt}` },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );

    // Routes overwhelmingly call `supabase.auth.getUser()` with no arg and
    // expect the current actor — short-circuit to the PAT owner so they work
    // without each route needing PAT-specific code.
    const patUser = {
      id: pat.owner.userId,
      email: pat.owner.email ?? undefined,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: { provider: "pat" },
      user_metadata: {},
      created_at: new Date(0).toISOString(),
    } as unknown as Awaited<ReturnType<typeof client.auth.getUser>>["data"]["user"];

    const origGetUser = client.auth.getUser.bind(client.auth);
    client.auth.getUser = (async (jwtArg?: string) => {
      if (jwtArg) return origGetUser(jwtArg);
      return { data: { user: patUser }, error: null };
    }) as typeof client.auth.getUser;

    return client;
  }

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {}
        },
      },
    }
  ) as SupabaseClient<Database>;
}
