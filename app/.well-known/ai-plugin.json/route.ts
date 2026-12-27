/**
 * AI plugin manifest (/.well-known/ai-plugin.json).
 *
 * Describes OPC Suite as an AI-consumable tool and points to the OpenAPI spec,
 * so agent frameworks and plugin-style clients can discover how to call the
 * REST API. Auth is OAuth 2.1 (or a bearer PAT for server-to-server use).
 */
import { NextRequest } from "next/server";
import { resolveBaseUrl } from "@/lib/oauth/base-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const base = resolveBaseUrl(req);

  const manifest = {
    schema_version: "v1",
    name_for_human: "OPC Suite",
    name_for_model: "opc_suite",
    description_for_human:
      "AI-powered all-in-one ERP & CRM. Manage CRM, sales, inventory, accounting, HR and payroll.",
    description_for_model:
      "Read and write the user's live OPC Suite business data: contacts, leads, deals, activities, notes, products, inventory, suppliers, purchases, quotations, sales orders, invoices, expense claims, projects, documents and HR employees. All access is scoped and audit-logged. Prefer the MCP server at /api/mcp for interactive assistants; use the REST API described in the OpenAPI spec for direct HTTP calls.",
    auth: {
      type: "oauth",
      authorization_url: `${base}/oauth/authorize`,
      token_url: `${base}/oauth/token`,
      scope: "all",
      authorization_content_type: "application/x-www-form-urlencoded",
    },
    api: {
      type: "openapi",
      url: `${base}/openapi.json`,
    },
    logo_url: `${base}/icon.svg`,
    legal_info_url: `${base}/`,
  };

  return Response.json(manifest, {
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
