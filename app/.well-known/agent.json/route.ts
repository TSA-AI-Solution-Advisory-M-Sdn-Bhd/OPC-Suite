/**
 * Agent2Agent (A2A) Agent Card — original /.well-known/agent.json convention.
 * See lib/a2a/agent-card.ts for the full card definition.
 */
import { NextRequest } from "next/server";
import { resolveBaseUrl } from "@/lib/oauth/base-url";
import { buildAgentCard } from "@/lib/a2a/agent-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const base = resolveBaseUrl(req);
  return Response.json(buildAgentCard(base), {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}
