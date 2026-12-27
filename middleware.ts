import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { pathname } = request.nextUrl;

  // Allow PAT- and OAuth-authenticated API requests to pass through without cookie auth
  const authHeader = request.headers.get("authorization") ?? "";
  if (
    pathname.startsWith("/api/") &&
    (authHeader.startsWith("Bearer opc_pat_") || authHeader.startsWith("Bearer opc_oat_"))
  ) {
    return supabaseResponse;
  }

  // The MCP endpoint must always reach the route handler so it can answer
  // unauthenticated probes with `401 + WWW-Authenticate: Bearer
  // resource_metadata=…` per RFC 9728 — without that header, MCP clients
  // cannot discover the OAuth metadata.
  if (pathname.startsWith("/api/mcp")) {
    return supabaseResponse;
  }

  // OAuth 2.1 + MCP discovery endpoints must be reachable without auth so
  // Claude Desktop / Codex / Cursor can complete the authorization flow.
  if (
    pathname.startsWith("/.well-known/") ||
    pathname === "/oauth/register" ||
    pathname === "/oauth/token" ||
    pathname === "/oauth/revoke"
  ) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Public paths that don't require auth
  // /oauth/authorize is special: it requires an OPC user session, but it
  // handles the redirect-to-login itself via /login?returnTo=… so the user's
  // OAuth state is preserved across the round-trip.
  const isPublic =
    pathname.startsWith("/login") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/oauth/authorize") ||
    pathname.startsWith("/offline") ||
    pathname.startsWith("/opengraph-image") ||
    pathname.startsWith("/twitter-image") ||
    pathname.startsWith("/apple-icon") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/webhooks");

  // Redirect unauthenticated users to login
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from the login page
  if (user && pathname.startsWith("/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|sitemap\\.xml|robots\\.txt|manifest\\.webmanifest|browserconfig\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|json|woff2?)$).*)",
  ],
};
