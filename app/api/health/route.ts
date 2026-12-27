import { NextResponse } from "next/server";

// Tiny "is the server reachable" probe used by the offline banner in
// `components/pwa/offline-indicator.tsx`. Intentionally trivial — no DB
// calls, no auth — so it stays cheap to poll every 30s and a failure
// here unambiguously means "the network can't reach our edge", not
// "Postgres is having a bad day". Returns 200 with a small JSON body.
//
// `dynamic = "force-dynamic"` + `cache: "no-store"` on the client side
// keeps every poll a real round-trip instead of a service-worker hit,
// which would mask actual outages while the SW still has a fresh cache.
// We deliberately stay on the default Node runtime: the body is so
// small that edge cold-start savings are noise, and Node lets us add
// a Supabase ping later without rewriting the route.
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { ok: true, ts: Date.now() },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
