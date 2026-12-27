/**
 * Builds an OpenAPI 3.1 document describing the agent-relevant subset of the
 * OPC Suite REST API. This is intentionally a curated, stable surface (the
 * resources that map to MCP scopes) rather than an auto-generated dump of
 * every internal route, so AI agents and tools like ChatGPT Actions can
 * consume it reliably.
 *
 * Auth: every endpoint accepts either a bearer personal access token
 * (opc_pat_…) or an OAuth 2.1 access token, enforced server-side via
 * requireScope().
 */

interface ResourceDef {
  /** Collection path segment, e.g. "contacts". */
  path: string;
  /** Human tag / grouping. */
  tag: string;
  /** Singular noun for summaries, e.g. "contact". */
  singular: string;
  /** Scope prefix, e.g. "contacts" → contacts.read / contacts.write. */
  scope: string;
  /** Whether an /{id} item route exists (GET/PATCH/DELETE). */
  hasItem: boolean;
  /** Whether the collection supports a ?q= search param. */
  searchable?: boolean;
}

const RESOURCES: ResourceDef[] = [
  { path: "contacts", tag: "CRM", singular: "contact", scope: "contacts", hasItem: true, searchable: true },
  { path: "leads", tag: "CRM", singular: "lead", scope: "leads", hasItem: true },
  { path: "deals", tag: "CRM", singular: "deal", scope: "deals", hasItem: true },
  { path: "activities", tag: "CRM", singular: "activity", scope: "activities", hasItem: true },
  { path: "notes", tag: "CRM", singular: "note", scope: "notes", hasItem: true },
  { path: "products", tag: "Inventory", singular: "product", scope: "products", hasItem: true, searchable: true },
  { path: "inventory", tag: "Inventory", singular: "inventory item", scope: "inventory", hasItem: true },
  { path: "suppliers", tag: "Inventory", singular: "supplier", scope: "suppliers", hasItem: true },
  { path: "purchases", tag: "Inventory", singular: "purchase order", scope: "purchases", hasItem: true },
  { path: "quotations", tag: "Sales", singular: "quotation", scope: "quotations", hasItem: true },
  { path: "sales-orders", tag: "Sales", singular: "sales order", scope: "sales", hasItem: true },
  { path: "invoices", tag: "Accounting", singular: "invoice", scope: "accounting", hasItem: true },
  { path: "claims", tag: "Accounting", singular: "expense claim", scope: "claims", hasItem: true },
  { path: "projects", tag: "Work", singular: "project", scope: "projects", hasItem: true },
  { path: "documents", tag: "Work", singular: "document", scope: "documents", hasItem: true },
  { path: "agent-tasks", tag: "Work", singular: "agent task", scope: "agent-tasks", hasItem: true },
  { path: "hrm/employees", tag: "HR", singular: "employee", scope: "hrm", hasItem: true },
];

type OpenApiOperation = Record<string, unknown>;

function collectionOps(r: ResourceDef): Record<string, OpenApiOperation> {
  const listParams = r.searchable
    ? [
        {
          name: "q",
          in: "query",
          required: false,
          description: `Search ${r.path} by name/email/company.`,
          schema: { type: "string" },
        },
      ]
    : [];

  return {
    get: {
      tags: [r.tag],
      summary: `List ${r.path}`,
      operationId: `list_${r.scope}`,
      security: [{ bearerAuth: [`${r.scope}.read`] }, { oauth2: [`${r.scope}.read`] }],
      parameters: listParams,
      responses: {
        "200": {
          description: `A list of ${r.path}.`,
          content: {
            "application/json": {
              schema: { type: "array", items: { type: "object", additionalProperties: true } },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
    post: {
      tags: [r.tag],
      summary: `Create a ${r.singular}`,
      operationId: `create_${r.scope}`,
      security: [{ bearerAuth: [`${r.scope}.write`] }, { oauth2: [`${r.scope}.write`] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
      responses: {
        "200": {
          description: `The created ${r.singular}.`,
          content: { "application/json": { schema: { type: "object", additionalProperties: true } } },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  };
}

function itemOps(r: ResourceDef): Record<string, OpenApiOperation> {
  const idParam = {
    name: "id",
    in: "path",
    required: true,
    description: `The ${r.singular} ID.`,
    schema: { type: "string" },
  };

  return {
    get: {
      tags: [r.tag],
      summary: `Get a ${r.singular}`,
      operationId: `get_${r.scope}`,
      security: [{ bearerAuth: [`${r.scope}.read`] }, { oauth2: [`${r.scope}.read`] }],
      parameters: [idParam],
      responses: {
        "200": {
          description: `The requested ${r.singular}.`,
          content: { "application/json": { schema: { type: "object", additionalProperties: true } } },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { description: "Not found." },
      },
    },
    patch: {
      tags: [r.tag],
      summary: `Update a ${r.singular}`,
      operationId: `update_${r.scope}`,
      security: [{ bearerAuth: [`${r.scope}.write`] }, { oauth2: [`${r.scope}.write`] }],
      parameters: [idParam],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { type: "object", additionalProperties: true } } },
      },
      responses: {
        "200": {
          description: `The updated ${r.singular}.`,
          content: { "application/json": { schema: { type: "object", additionalProperties: true } } },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { description: "Not found." },
      },
    },
    delete: {
      tags: [r.tag],
      summary: `Delete a ${r.singular}`,
      operationId: `delete_${r.scope}`,
      security: [{ bearerAuth: [`${r.scope}.write`] }, { oauth2: [`${r.scope}.write`] }],
      parameters: [idParam],
      responses: {
        "200": { description: `The ${r.singular} was deleted.` },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { description: "Not found." },
      },
    },
  };
}

export function buildOpenApiSpec(base: string) {
  const paths: Record<string, unknown> = {};

  for (const r of RESOURCES) {
    paths[`/api/${r.path}`] = collectionOps(r);
    if (r.hasItem) {
      paths[`/api/${r.path}/{id}`] = itemOps(r);
    }
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "OPC Suite API",
      description:
        "REST API for OPC Suite — an AI-powered all-in-one ERP & CRM. Authenticate with a bearer personal access token (opc_pat_…) or an OAuth 2.1 access token. All access is scoped and audit-logged. An MCP server is also available at /api/mcp for AI agents.",
      version: "1.0.0",
      contact: { name: "OPC Suite" },
    },
    servers: [{ url: base, description: "OPC Suite" }],
    security: [{ bearerAuth: [] }, { oauth2: [] }],
    tags: [
      { name: "CRM", description: "Contacts, leads, deals, activities and notes." },
      { name: "Sales", description: "Quotations and sales orders." },
      { name: "Inventory", description: "Products, stock, suppliers and purchasing." },
      { name: "Accounting", description: "Invoices and expense claims." },
      { name: "HR", description: "Employees, leave and payroll." },
      { name: "Work", description: "Projects, documents and agent tasks." },
    ],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Personal access token (opc_pat_…) from /dashboard/settings/developer.",
        },
        oauth2: {
          type: "oauth2",
          description: "OAuth 2.1 authorization code + PKCE.",
          flows: {
            authorizationCode: {
              authorizationUrl: `${base}/oauth/authorize`,
              tokenUrl: `${base}/oauth/token`,
              scopes: {},
            },
          },
        },
      },
      responses: {
        Unauthorized: {
          description: "Missing or invalid credentials.",
          content: {
            "application/json": {
              schema: { type: "object", properties: { error: { type: "string" } } },
            },
          },
        },
        Forbidden: {
          description: "The token lacks the required scope.",
          content: {
            "application/json": {
              schema: { type: "object", properties: { error: { type: "string" } } },
            },
          },
        },
      },
    },
  };
}
