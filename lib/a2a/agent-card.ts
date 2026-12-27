/**
 * Agent2Agent (A2A) Agent Card builder.
 *
 * Publishes a machine-readable description of the OPC Suite agent so that
 * other AI agents and agent registries can discover what OPC can do and how
 * to connect. OPC's live transport is the Model Context Protocol (MCP) server
 * at /api/mcp, secured with OAuth 2.1 (authorization_code + PKCE) or a bearer
 * personal access token. The card is served at both /.well-known/agent.json
 * (original convention) and /.well-known/agent-card.json (A2A v0.2+).
 *
 * Spec: https://a2a-protocol.org
 */

import { MCP_SCOPES } from "@/lib/auth/pat";

function scopeDescriptions(): Record<string, string> {
  const out: Record<string, string> = { all: "Full read/write access to all modules" };
  for (const scope of MCP_SCOPES) out[scope] = humanizeScope(scope);
  return out;
}

function humanizeScope(scope: string): string {
  const [resource, action] = scope.split(".");
  const verb = action === "write" ? "Read and write" : "Read";
  return `${verb} ${resource.replace(/-/g, " ")}`;
}

export function buildAgentCard(base: string) {
  const allScopes = [...MCP_SCOPES, "all"];

  return {
    protocolVersion: "0.2.0",
    name: "OPC Suite",
    description:
      "AI-powered all-in-one ERP & CRM. Connect an AI agent to read and write live business data — CRM, sales orders, quotations, inventory, purchasing, accounting, tax, HR and payroll — with scoped permissions and full audit logging.",
    url: `${base}/api/mcp`,
    preferredTransport: "MCP",
    additionalInterfaces: [
      { transport: "MCP", url: `${base}/api/mcp` },
      { transport: "HTTP+JSON", url: `${base}/api` },
    ],
    provider: {
      organization: "OPC Suite",
      url: base,
    },
    version: "1.0.0",
    documentationUrl: `${base}/dashboard/settings/developer`,
    iconUrl: `${base}/icon.svg`,
    capabilities: {
      streaming: true,
      pushNotifications: false,
      stateTransitionHistory: false,
    },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["text/plain", "application/json"],
    securitySchemes: {
      oauth2: {
        type: "oauth2",
        description:
          "OAuth 2.1 authorization code + PKCE. Discovery: /.well-known/oauth-authorization-server",
        flows: {
          authorizationCode: {
            authorizationUrl: `${base}/oauth/authorize`,
            tokenUrl: `${base}/oauth/token`,
            scopes: scopeDescriptions(),
          },
        },
      },
      bearer: {
        type: "http",
        scheme: "bearer",
        description:
          "Personal access token (opc_pat_…) generated in /dashboard/settings/developer.",
      },
    },
    security: [{ oauth2: allScopes }, { bearer: [] }],
    skills: [
      {
        id: "crm",
        name: "CRM & sales pipeline",
        description:
          "Manage contacts, leads, deals, activities, notes and calendar events.",
        tags: ["crm", "contacts", "leads", "deals", "sales-pipeline"],
        examples: [
          "Create a new contact for Acme Corp",
          "List deals closing this month",
          "Log a call activity on lead #42",
        ],
      },
      {
        id: "sales",
        name: "Sales orders & quotations",
        description:
          "Create and manage quotations and sales orders, convert quotes to orders.",
        tags: ["sales", "orders", "quotations", "invoicing"],
        examples: [
          "Draft a quotation for 10 units of SKU-100",
          "Convert quotation Q-2026-001 to a sales order",
        ],
      },
      {
        id: "inventory",
        name: "Inventory & purchasing",
        description:
          "Manage products, stock levels, purchases and suppliers.",
        tags: ["inventory", "products", "purchases", "suppliers", "warehouse"],
        examples: [
          "Check stock level for SKU-200",
          "Create a purchase order to supplier ABC",
        ],
      },
      {
        id: "accounting",
        name: "Accounting & tax",
        description:
          "Access accounting records, tax compliance and expense claims.",
        tags: ["accounting", "tax", "e-invoicing", "expense-claims", "finance"],
        examples: [
          "Summarise this month's profit and loss",
          "Create an expense claim for RM120 travel",
        ],
      },
      {
        id: "hr",
        name: "HR & payroll",
        description: "Manage employees, leave, attendance and payroll runs.",
        tags: ["hrm", "payroll", "employees", "leave", "attendance"],
        examples: [
          "List employees on leave next week",
          "Show the latest payroll run summary",
        ],
      },
      {
        id: "work",
        name: "Projects, documents & tasks",
        description:
          "Manage projects, documents and delegated agent tasks.",
        tags: ["projects", "documents", "agent-tasks"],
        examples: [
          "Create a project task assigned to me",
          "Find the latest signed contract document",
        ],
      },
    ],
  };
}
