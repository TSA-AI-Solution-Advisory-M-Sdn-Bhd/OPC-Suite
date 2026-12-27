/**
 * MCP tool registry — the single source of truth for every tool exposed to
 * external AI agents (Claude, Codex, Cursor, ...) via either:
 *   1. The hosted Streamable HTTP endpoint (`/api/mcp`)
 *   2. The local stdio wrapper package (`@opc/mcp-server`)
 *
 * Each tool declares the scope it requires and the REST endpoint it proxies
 * to. This lets us add new tools by appending to a single array.
 */
import type { McpScope } from "@/lib/auth/pat";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

/**
 * MCP tool annotations as required by the spec and the Anthropic Connectors
 * Directory. See https://modelcontextprotocol.io/specification — section
 * "tool annotations".
 */
export interface McpToolAnnotations {
  /** Human-readable display name shown in client UIs (Claude, Cursor, etc.). */
  title: string;
  /** True if the tool only reads data and never mutates state. */
  readOnlyHint: boolean;
  /** True if the tool may delete or otherwise irreversibly destroy data. */
  destructiveHint: boolean;
  /** True if calling the tool repeatedly with the same args is safe. */
  idempotentHint: boolean;
  /** True if the tool reaches outside the local OPC workspace (e.g. third-party APIs). */
  openWorldHint: boolean;
}

export interface McpToolDef {
  /** Tool name shown to the model (snake_case is convention). */
  name: string;
  /** Human-readable description used by the model to pick the right tool. */
  description: string;
  /** JSON Schema for the tool's input arguments. */
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
  /**
   * Alternate argument names a tool still accepts, keyed by the canonical
   * property. Several schemas previously declared the wrong field name; the
   * old name keeps working via `build`, and listing it here stops the
   * validator from reporting the canonical field as missing.
   */
  argAliases?: Record<string, string[]>;
  /** Coarse permission gate. */
  scope: McpScope;
  /** HTTP verb for the underlying REST call. */
  method: HttpMethod;
  /**
   * Optional explicit annotations override. If omitted, sensible defaults
   * are derived from `method` and `name` by `deriveToolAnnotations`.
   */
  annotations?: Partial<McpToolAnnotations>;
  /**
   * Builds the call shape from validated args. Path may contain templated
   * segments — they're substituted at call time from `args`.
   */
  build: (args: Record<string, unknown>) => {
    path: string;
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
  };
}

/**
 * Derive MCP tool annotations from the tool's HTTP method and snake_case name.
 *
 * - GET    → readOnly + idempotent
 * - DELETE → destructive + idempotent
 * - POST   → write, not destructive (covers create_*, send_*, etc.)
 * - PATCH  → write, not destructive, idempotent
 *
 * `openWorldHint` is `false` for all OPC tools because every tool only
 * touches the caller's own workspace via Supabase (no third-party APIs).
 *
 * Per-tool overrides via `annotations` win over these defaults.
 */
export function deriveToolAnnotations(tool: McpToolDef): McpToolAnnotations {
  const titleFromName = tool.name
    .split("_")
    .map((part) => (part.length === 0 ? part : part[0].toUpperCase() + part.slice(1)))
    .join(" ");

  const base: McpToolAnnotations = {
    title: titleFromName,
    readOnlyHint: tool.method === "GET",
    destructiveHint: tool.method === "DELETE",
    idempotentHint: tool.method === "GET" || tool.method === "DELETE" || tool.method === "PATCH",
    openWorldHint: false,
  };

  return { ...base, ...tool.annotations };
}

const idArg = { type: "string", description: "UUID of the resource" };

/** Appended to every destructive tool so the model warns before calling. */
const DELETE_WARNING =
  "Permanently deletes the record — this cannot be undone. Confirm with the user before calling.";

/**
 * Drops undefined/null entries so we never send `"field": null` for arguments
 * the model simply omitted — several REST routes treat an explicit null as
 * "clear this column".
 */
function compact(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

/**
 * Returns the first defined value among `keys`. Used where the tool schema
 * accepts a friendly alias (e.g. `name`) for the column the backend actually
 * stores (`title`), so older agent prompts keep working.
 */
function pick(args: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) {
    if (args[k] !== undefined && args[k] !== null) return args[k];
  }
  return undefined;
}

/** Line item as accepted by the quotation/sales-order tools. */
type LineItemArg = {
  description?: unknown;
  quantity?: unknown;
  qty?: unknown;
  unit_price?: unknown;
  discount?: unknown;
  discount_pct?: unknown;
  tax_rate?: unknown;
  product_id?: unknown;
  item_id?: unknown;
  sort_order?: unknown;
};

/**
 * Normalises the `items` argument to the column names the target table uses.
 * `quotation_items` stores `quantity`; `sales_order_items` stores `qty`. Models
 * routinely pass either, so we accept both and translate.
 */
function normalizeItems(
  raw: unknown,
  qtyKey: "quantity" | "qty"
): Record<string, unknown>[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((entry, idx) => {
    const item = (entry ?? {}) as LineItemArg;
    const qty = item.quantity ?? item.qty ?? 1;
    const base: Record<string, unknown> = {
      description: item.description ?? "",
      [qtyKey]: Number(qty),
      unit_price: Number(item.unit_price ?? 0),
    };
    if (item.product_id) base.product_id = item.product_id;
    if (item.item_id) base.item_id = item.item_id;
    if (qtyKey === "quantity") {
      base.discount = Number(item.discount ?? 0);
      base.tax_rate = Number(item.tax_rate ?? 0);
      base.sort_order = item.sort_order === undefined ? idx : Number(item.sort_order);
    } else {
      base.discount_pct = Number(item.discount_pct ?? item.discount ?? 0);
    }
    return base;
  });
}

/**
 * Every column the contacts API accepts, so an agent can actually fill in a CRM
 * record. The schema previously advertised five of these, which meant the other
 * twenty-five were unreachable through MCP even though the backend took them.
 */
const CONTACT_FIELDS: Record<string, unknown> = {
  name: { type: "string" },
  email: { type: "string" },
  phone: { type: "string" },
  office_phone: { type: "string" },
  whatsapp: { type: "string" },
  company: { type: "string" },
  title: { type: "string", description: "Job title, e.g. 'Head of Procurement'" },
  status: {
    type: "string",
    enum: ["active", "inactive", "prospect"],
    description: "Contact lifecycle status. Defaults to 'active'.",
  },
  industry: { type: "string" },
  source: { type: "string", description: "Where the contact came from, e.g. referral, website, trade show" },
  website: { type: "string" },
  notes: { type: "string" },
  tags: { type: "array", items: { type: "string" } },
  date_of_birth: { type: "string", description: "YYYY-MM-DD" },
  is_business: { type: "boolean", description: "true for a company, false for an individual" },
  avatar_url: { type: "string" },
  address: { type: "string", description: "Single-line address. Use address_line_1/2 for structured entry." },
  address_line_1: { type: "string" },
  address_line_2: { type: "string" },
  city: { type: "string" },
  state: { type: "string" },
  state_region: { type: "string" },
  postal_code: { type: "string" },
  country: { type: "string" },
  country_code: { type: "string", description: "ISO-3166-1 alpha-2, e.g. MY" },
  tax_id: { type: "string", description: "Business registration or tax number" },
  tax_id_country: { type: "string", description: "ISO-3166-1 alpha-2 of the tax authority" },
  preferred_language: { type: "string", description: "e.g. en, zh, ms" },
  preferred_currency: { type: "string", description: "ISO-4217 code" },
  timezone: { type: "string", description: "IANA name, e.g. Asia/Kuala_Lumpur" },
};

/** JSON-Schema fragment shared by the tools that accept line items. */
function lineItemsSchema(qtyKey: "quantity" | "qty") {
  return {
    type: "array",
    description:
      "Line items. Totals are recalculated server-side from these — never send precomputed subtotal/tax/total.",
    items: {
      type: "object",
      properties: {
        description: { type: "string" },
        [qtyKey]: { type: "number", description: "Quantity" },
        unit_price: { type: "number" },
        discount: { type: "number", description: "Flat discount on this line" },
        tax_rate: { type: "number", description: "Percentage, e.g. 6 for 6%" },
        product_id: { type: "string", description: "Optional catalog product UUID" },
      },
      required: ["description", qtyKey, "unit_price"],
    },
  };
}

export const MCP_TOOLS: McpToolDef[] = [
  // ─── Contacts ────────────────────────────────────────────────
  {
    name: "list_contacts",
    description:
      "List contacts (leads, customers, partners) in the user's OPC workspace. Supports search and status filtering.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Substring match on name/email/company" },
        status: { type: "string", enum: ["active", "inactive", "prospect"] },
      },
    },
    scope: "contacts.read",
    method: "GET",
    build: (args) => ({
      path: "/api/contacts",
      // The route's search parameter is `q`; sending `search` filtered nothing.
      query: {
        q: pick(args, "search", "q") as string | undefined,
        status: args.status as string | undefined,
      },
    }),
  },
  {
    name: "get_contact",
    description: "Get full details for a single contact, including deals and activities.",
    inputSchema: {
      type: "object",
      properties: { id: idArg },
      required: ["id"],
    },
    scope: "contacts.read",
    method: "GET",
    build: (args) => ({ path: `/api/contacts/${args.id}` }),
  },
  {
    name: "create_contact",
    description:
      "Create a contact in the CRM. Supports the full record — addresses, tax identity, language and currency preferences — not just name and email.",
    inputSchema: {
      type: "object",
      properties: { ...CONTACT_FIELDS },
      required: ["name"],
    },
    scope: "contacts.write",
    method: "POST",
    build: (args) => ({ path: "/api/contacts", body: compact(args) }),
  },
  {
    name: "update_contact",
    description:
      "Update a contact. Any field left out is untouched. Supports the full record — addresses, tax identity, language and currency preferences — not just name and email.",
    inputSchema: {
      type: "object",
      properties: { id: idArg, ...CONTACT_FIELDS },
      required: ["id"],
    },
    scope: "contacts.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/contacts/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_contact",
    description: "Delete a contact. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "contacts.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/contacts/${args.id}` }),
  },

  // ─── Products ────────────────────────────────────────────────
  {
    name: "list_products",
    description: "List products in the catalog. Supports search and category filtering.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string" },
        category: { type: "string" },
      },
    },
    scope: "products.read",
    method: "GET",
    build: (args) => ({
      path: "/api/products",
      query: {
        q: pick(args, "search", "q") as string | undefined,
        category: args.category as string | undefined,
      },
    }),
  },
  {
    name: "get_product",
    description: "Get product details including brochures.",
    inputSchema: {
      type: "object",
      properties: { id: idArg },
      required: ["id"],
    },
    scope: "products.read",
    method: "GET",
    build: (args) => ({ path: `/api/products/${args.id}` }),
  },

  {
    name: "create_product",
    description: "Add a product to the catalog.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        sku: { type: "string" },
        description: { type: "string" },
        category: { type: "string" },
        price: { type: "number", description: "Selling price" },
        cost: { type: "number", description: "Cost price" },
        currency: { type: "string", description: "ISO-4217 code" },
        unit: { type: "string", description: "Unit of measure, e.g. pcs, kg, hour" },
        tax_rate: { type: "number", description: "Percentage, e.g. 6 for 6%" },
        barcode: { type: "string" },
        image_url: { type: "string" },
        is_active: { type: "boolean" },
        min_stock: { type: "number", description: "Reorder threshold" },
        weight: { type: "number" },
        dimensions: { type: "string" },
        notes: { type: "string" },
        specifications: { type: "string" },
      },
      required: ["name"],
    },
    scope: "products.write",
    method: "POST",
    build: (args) => ({ path: "/api/products", body: compact(args) }),
  },
  {
    name: "update_product",
    description: "Update a catalog product. Any field left out is untouched.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        name: { type: "string" },
        sku: { type: "string" },
        description: { type: "string" },
        category: { type: "string" },
        price: { type: "number", description: "Selling price" },
        cost: { type: "number", description: "Cost price" },
        currency: { type: "string", description: "ISO-4217 code" },
        unit: { type: "string", description: "Unit of measure, e.g. pcs, kg, hour" },
        tax_rate: { type: "number", description: "Percentage, e.g. 6 for 6%" },
        barcode: { type: "string" },
        image_url: { type: "string" },
        is_active: { type: "boolean" },
        min_stock: { type: "number", description: "Reorder threshold" },
        weight: { type: "number" },
        dimensions: { type: "string" },
        notes: { type: "string" },
        specifications: { type: "string" },
      },
      required: ["id"],
    },
    scope: "products.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/products/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_product",
    description: "Delete a product from the catalog. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "products.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/products/${args.id}` }),
  },

  // ─── Inventory ───────────────────────────────────────────────
  {
    name: "list_inventory",
    description:
      "List inventory items with stock levels. Pass low_stock=true to surface items at or below reorder point.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string" },
        low_stock: { type: "boolean" },
      },
    },
    scope: "inventory.read",
    method: "GET",
    build: (args) => ({
      path: "/api/inventory",
      query: {
        q: pick(args, "search", "q") as string | undefined,
        low_stock: args.low_stock as boolean | undefined,
      },
    }),
  },
  {
    name: "create_inventory_item",
    description: "Add an item to inventory. Use adjust_inventory afterwards to set its opening stock so the movement is recorded.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        sku: { type: "string" },
        product_id: { type: "string", description: "Link to a catalog product" },
        uom: { type: "string", description: "Unit of measure, e.g. pcs, kg" },
        reorder_point: { type: "number" },
        cost_price: { type: "number" },
        currency: { type: "string" },
        location: { type: "string" },
        supplier_id: { type: "string" },
        barcode: { type: "string" },
        category: { type: "string" },
      },
      required: ["name"],
    },
    scope: "inventory.write",
    method: "POST",
    build: (args) => ({ path: "/api/inventory", body: compact(args) }),
  },
  {
    name: "adjust_inventory",
    description: "Adjust stock for an inventory item. type: 'in' (receive), 'out' (consume), 'adjust' (set exact).",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        type: { type: "string", enum: ["in", "out", "adjust"] },
        qty: { type: "number" },
        notes: { type: "string" },
      },
      required: ["id", "type", "qty"],
    },
    scope: "inventory.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/inventory/${id}/adjust`, body: rest };
    },
  },

  {
    name: "update_inventory_item",
    description: "Update an inventory item's details. Use adjust_inventory to change stock quantities — it records a movement.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        name: { type: "string" },
        sku: { type: "string" },
        product_id: { type: "string" },
        reorder_point: { type: "number" },
        cost_price: { type: "number" },
        currency: { type: "string" },
        location: { type: "string" },
        uom: { type: "string", description: "Unit of measure" },
        supplier_id: { type: "string" },
        lead_time_days: { type: "number" },
        max_stock_level: { type: "number" },
        barcode: { type: "string" },
        category: { type: "string" },
        is_active: { type: "boolean" },
      },
      required: ["id"],
    },
    scope: "inventory.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/inventory/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_inventory_item",
    description: "Delete an inventory item along with its stock history. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "inventory.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/inventory/${args.id}` }),
  },

  // ─── Sales Orders ────────────────────────────────────────────
  {
    name: "list_sales_orders",
    description: "List sales orders. Filter by status (draft|confirmed|shipped|delivered) and search.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string" },
        search: { type: "string" },
      },
    },
    scope: "sales.read",
    method: "GET",
    build: (args) => ({
      path: "/api/sales-orders",
      query: {
        status: args.status as string | undefined,
        q: pick(args, "search", "q") as string | undefined,
      },
    }),
  },
  {
    name: "create_sales_order",
    description:
      "Create a new sales order, optionally with its line items. The SO number is generated server-side when omitted, and subtotal/total are recalculated from the items.",
    inputSchema: {
      type: "object",
      properties: {
        contact_id: idArg,
        so_number: { type: "string", description: "Optional. Auto-generated (SO-YYYYMMDD-NNNN) when omitted." },
        currency: { type: "string", description: "ISO-4217 code. Inherited from the contact's country default when omitted." },
        order_date: { type: "string", description: "YYYY-MM-DD" },
        delivery_date: { type: "string", description: "YYYY-MM-DD" },
        status: { type: "string", enum: ["draft", "confirmed", "processing", "shipped", "delivered", "cancelled"] },
        shipping_address: { type: "string" },
        billing_address: { type: "string" },
        notes: { type: "string" },
        deal_id: { type: "string", description: "The pipeline deal this order came from" },
        customer_po_number: { type: "string", description: "The customer's own purchase order reference" },
        reference_number: { type: "string" },
        payment_terms: { type: "string", description: "e.g. NET30, COD" },
        priority: { type: "string", description: "e.g. low, normal, high" },
        salesperson: { type: "string" },
        discount: { type: "number", description: "Order-level discount amount" },
        freight_charges: { type: "number" },
        carrier: { type: "string" },
        tracking_number: { type: "string" },
        items: lineItemsSchema("qty"),
      },
      required: ["contact_id"],
    },
    scope: "sales.write",
    method: "POST",
    build: (args) => ({
      path: "/api/sales-orders",
      body: compact({
        contact_id: args.contact_id,
        so_number: args.so_number,
        currency: args.currency,
        order_date: args.order_date,
        delivery_date: args.delivery_date,
        status: args.status,
        shipping_address: args.shipping_address,
        billing_address: args.billing_address,
        notes: args.notes,
        deal_id: args.deal_id,
        customer_po_number: args.customer_po_number,
        reference_number: args.reference_number,
        payment_terms: args.payment_terms,
        priority: args.priority,
        salesperson: args.salesperson,
        discount: args.discount,
        freight_charges: args.freight_charges,
        carrier: args.carrier,
        tracking_number: args.tracking_number,
        items: normalizeItems(args.items, "qty"),
      }),
    }),
  },
  {
    name: "update_sales_order",
    description:
      "Edit a sales order's own fields. Status is not editable here — use transition_sales_order, which runs the state machine and its stock, accounting and notification side effects.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        contact_id: { type: "string" },
        so_number: { type: "string" },
        order_date: { type: "string", description: "YYYY-MM-DD" },
        delivery_date: { type: "string", description: "YYYY-MM-DD" },
        currency: { type: "string", description: "ISO-4217 code" },
        shipping_address: { type: "string" },
        billing_address: { type: "string" },
        notes: { type: "string" },
        deal_id: { type: "string" },
        customer_po_number: { type: "string" },
        reference_number: { type: "string" },
        payment_terms: { type: "string", description: "e.g. NET30, COD" },
        priority: { type: "string" },
        salesperson: { type: "string" },
        discount: { type: "number", description: "Order-level discount amount" },
        freight_charges: { type: "number" },
        carrier: { type: "string" },
        tracking_number: { type: "string" },
        stage: {
          type: "string",
          description:
            "Stage name or UUID from the workspace's own sales pipeline (Settings → Pipeline). Independent of `status` — use this when the business models its flow with custom stages. Discover them with list_pipeline_stages.",
        },
      },
      required: ["id"],
    },
    scope: "sales.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/sales-orders/${id}`, body: compact(rest) };
    },
  },
  {
    name: "transition_sales_order",
    description:
      "Move a sales order to its next state. The stage list is configured per workspace in Settings → Automation — a services business typically runs draft→confirmed→delivered with no shipping steps, while the default for goods is draft→confirmed→processing→shipped→delivered. Anything not yet delivered can be cancelled. This is the only way to change status: it reserves and deducts stock, writes payment and tax records, and sends the customer notification. If a transition is refused, the error names the stages this workspace actually uses.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        to_status: {
          type: "string",
          enum: ["confirmed", "processing", "shipped", "delivered", "cancelled"],
        },
        payment_slip_url: { type: "string", description: "Proof of payment, when confirming against a transfer" },
      },
      required: ["id", "to_status"],
    },
    scope: "sales.write",
    method: "POST",
    build: (args) => {
      const { id } = args;
      return {
        path: `/api/sales-orders/${id}/transition`,
        body: compact({ to_status: args.to_status, payment_slip_url: args.payment_slip_url }),
      };
    },
  },
  {
    name: "add_sales_order_item",
    description:
      "Append a line item to an existing sales order. The order's subtotal and total are recalculated automatically.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the sales order" },
        description: { type: "string" },
        qty: { type: "number" },
        unit_price: { type: "number" },
        discount_pct: { type: "number", description: "Percentage discount on this line, e.g. 10 for 10%" },
        product_id: { type: "string", description: "Optional catalog product UUID" },
        item_id: { type: "string", description: "Optional inventory item UUID" },
      },
      required: ["id", "description", "qty", "unit_price"],
    },
    scope: "sales.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/sales-orders/${id}/items`, body: compact(rest) };
    },
  },

  {
    name: "delete_sales_order",
    description: "Delete a sales order and its line items. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "sales.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/sales-orders/${args.id}` }),
  },
  {
    name: "update_sales_order_item",
    description: "Edit a line item on a sales order. The order's totals are recalculated.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the sales order" },
        item_id: { type: "string", description: "UUID of the line item" },
        description: { type: "string" },
        qty: { type: "number" },
        unit_price: { type: "number" },
        discount_pct: { type: "number", description: "Percentage, e.g. 10 for 10%" },
      },
      required: ["id", "item_id"],
    },
    scope: "sales.write",
    method: "PATCH",
    build: (args) => {
      const { id, item_id, ...rest } = args;
      return { path: `/api/sales-orders/${id}/items/${item_id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_sales_order_item",
    description:
      "Remove a single line item from a sales order. The order's totals are recalculated. " + DELETE_WARNING,
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the sales order" },
        item_id: { type: "string", description: "UUID of the line item to remove" },
      },
      required: ["id", "item_id"],
    },
    scope: "sales.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/sales-orders/${args.id}/items/${args.item_id}` }),
  },

  // ─── Quotations ──────────────────────────────────────────────
  {
    name: "list_quotations",
    description: "List quotations. Filter by status (draft|sent|accepted|rejected|expired).",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string" },
        search: { type: "string" },
      },
    },
    scope: "quotations.read",
    method: "GET",
    build: (args) => ({
      path: "/api/quotations",
      query: {
        status: args.status as string | undefined,
        search: args.search as string | undefined,
      },
    }),
  },
  {
    name: "create_quotation",
    description:
      "Create a new quotation with line items. The quotation number, subtotal, tax and total are generated server-side from the items — do not pass them.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Quotation title, e.g. 'Website redesign — Acme Corp'" },
        contact_id: idArg,
        contact_name: { type: "string" },
        contact_email: { type: "string" },
        contact_company: { type: "string" },
        contact_phone: { type: "string" },
        currency: { type: "string", description: "ISO-4217 code. Defaults to the workspace currency (MYR)." },
        valid_until: { type: "string", description: "YYYY-MM-DD" },
        notes: { type: "string" },
        terms: { type: "string" },
        tax_rate: { type: "number", description: "Percentage applied to the discounted subtotal, e.g. 6 for 6%" },
        discount_type: { type: "string", enum: ["fixed", "percentage"] },
        discount_value: { type: "number" },
        project_id: { type: "string" },
        template: { type: "string", description: "Quotation template name. Defaults to 'default'." },
        header_html: { type: "string", description: "Custom header markup for the rendered quotation" },
        footer_html: { type: "string", description: "Custom footer markup for the rendered quotation" },
        items: lineItemsSchema("quantity"),
      },
      required: ["title"],
    },
    argAliases: { title: ["name", "subject"] },
    scope: "quotations.write",
    method: "POST",
    build: (args) => ({
      path: "/api/quotations",
      body: compact({
        title: pick(args, "title", "name", "subject"),
        contact_id: args.contact_id,
        contact_name: args.contact_name,
        contact_email: args.contact_email,
        contact_company: args.contact_company,
        contact_phone: args.contact_phone,
        currency: args.currency,
        valid_until: args.valid_until,
        notes: args.notes,
        terms: args.terms,
        tax_rate: args.tax_rate,
        discount_type: args.discount_type,
        discount_value: args.discount_value,
        project_id: args.project_id,
        template: args.template,
        header_html: args.header_html,
        footer_html: args.footer_html,
        items: normalizeItems(args.items, "quantity") ?? [],
      }),
    }),
  },

  {
    name: "update_quotation",
    description: "Edit a quotation. Totals are recalculated from its line items, so subtotal/tax/total are not settable.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        title: { type: "string" },
        contact_id: { type: "string" },
        contact_name: { type: "string" },
        contact_email: { type: "string" },
        contact_phone: { type: "string" },
        contact_company: { type: "string" },
        currency: { type: "string" },
        valid_until: { type: "string", description: "YYYY-MM-DD" },
        status: { type: "string", enum: ["draft", "sent", "accepted", "rejected", "expired"] },
        notes: { type: "string" },
        terms: { type: "string" },
        tax_rate: { type: "number", description: "Percentage" },
        discount_type: { type: "string", enum: ["fixed", "percentage"] },
        discount_value: { type: "number" },
        project_id: { type: "string" },
      },
      required: ["id"],
    },
    scope: "quotations.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/quotations/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_quotation",
    description: "Delete a quotation and its line items. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "quotations.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/quotations/${args.id}` }),
  },

  // ─── Accounting ──────────────────────────────────────────────
  {
    name: "get_profit_and_loss",
    description:
      "Profit & Loss summary. Pass from/to for an explicit date range, or year for a whole calendar year. Defaults to the current year.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Start of the range, YYYY-MM-DD" },
        to: { type: "string", description: "End of the range, YYYY-MM-DD" },
        year: { type: "number", description: "Calendar year, used when from/to are omitted" },
        project_id: { type: "string", description: "Limit to a single project" },
      },
    },
    scope: "accounting.read",
    method: "GET",
    build: (args) => ({
      path: "/api/accounting/pl",
      query: {
        from: args.from as string | undefined,
        to: args.to as string | undefined,
        year: args.year as number | undefined,
        project_id: args.project_id as string | undefined,
      },
    }),
  },
  {
    name: "get_balance_sheet",
    description: "Balance sheet at a point in time.",
    inputSchema: {
      type: "object",
      properties: { as_of: { type: "string", description: "YYYY-MM-DD" } },
    },
    scope: "accounting.read",
    method: "GET",
    build: (args) => ({
      path: "/api/accounting/balance-sheet",
      query: { as_of: args.as_of as string | undefined },
    }),
  },
  {
    name: "get_aging_report",
    description:
      "AR/AP aging buckets (current, 0-30, 31-60, 61-90, 90+). type=receivable reports outstanding customer sales orders; type=payable reports outstanding supplier purchase orders.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["receivable", "payable"], description: "receivable = AR, payable = AP" },
      },
      required: ["type"],
    },
    scope: "accounting.read",
    method: "GET",
    build: (args) => {
      // The endpoint speaks "ar"/"ap". Passing "receivable" through unmapped
      // used to fall into the else branch and silently return payables.
      const raw = String(args.type ?? "receivable").toLowerCase();
      const type = raw === "payable" || raw === "ap" ? "ap" : "ar";
      return { path: "/api/accounting/aging", query: { type } };
    },
  },
  {
    name: "get_accounting_summary",
    description:
      "Dashboard-style accounting summary: total revenue, expenses, net profit, outstanding AR/AP.",
    inputSchema: { type: "object", properties: {} },
    scope: "accounting.read",
    method: "GET",
    build: () => ({ path: "/api/accounting/summary" }),
  },

  // ─── Suppliers ───────────────────────────────────────────────
  {
    name: "list_suppliers",
    description: "List suppliers (vendors) with payment terms.",
    inputSchema: { type: "object", properties: {} },
    scope: "suppliers.read",
    method: "GET",
    build: () => ({ path: "/api/suppliers" }),
  },
  {
    name: "create_supplier",
    description: "Create a new supplier.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        code: { type: "string" },
        email: { type: "string" },
        currency: { type: "string" },
        payment_terms: { type: "string", description: "e.g. 'Net 30'" },
      },
      required: ["name"],
    },
    scope: "suppliers.write",
    method: "POST",
    build: (args) => ({ path: "/api/suppliers", body: args }),
  },
  {
    name: "list_supplier_products",
    description: "List products supplied by a specific supplier.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "suppliers.read",
    method: "GET",
    build: (args) => ({ path: `/api/suppliers/${args.id}/products` }),
  },

  // ─── Purchases ───────────────────────────────────────────────
  {
    name: "link_supplier_product",
    description: "Link a catalog product to a supplier, so it appears in that supplier's product list.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the supplier" },
        product_id: { type: "string", description: "UUID of the catalog product" },
      },
      required: ["id", "product_id"],
    },
    scope: "suppliers.write",
    method: "POST",
    build: (args) => ({
      path: `/api/suppliers/${args.id}/products`,
      body: { product_id: args.product_id },
    }),
  },

  // ─── Purchases ───────────────────────────────────────────────
  {
    name: "list_purchases",
    description: "List purchase orders. Filter by status (draft|sent|received) or supplier_id.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string" },
        supplier_id: { type: "string" },
      },
    },
    scope: "purchases.read",
    method: "GET",
    build: (args) => ({
      path: "/api/purchases",
      query: {
        status: args.status as string | undefined,
        supplier_id: args.supplier_id as string | undefined,
      },
    }),
  },
  {
    name: "create_purchase",
    description:
      "Create a new purchase order. The PO number is generated server-side when omitted, and the currency defaults to the supplier's currency. Add line items with add_purchase_item, then record delivery with receive_purchase.",
    inputSchema: {
      type: "object",
      properties: {
        supplier_id: idArg,
        po_number: { type: "string", description: "Optional. Auto-generated (PO-YYYYMMDD-NNNN) when omitted." },
        currency: { type: "string", description: "ISO-4217 code. Inherited from the supplier when omitted." },
        order_date: { type: "string", description: "YYYY-MM-DD" },
        expected_date: { type: "string", description: "YYYY-MM-DD" },
        shipping_address: { type: "string" },
        notes: { type: "string" },
        project_id: { type: "string" },
      },
      required: ["supplier_id"],
    },
    scope: "purchases.write",
    method: "POST",
    build: (args) => ({
      path: "/api/purchases",
      body: compact({
        supplier_id: args.supplier_id,
        po_number: args.po_number,
        currency: args.currency,
        order_date: args.order_date,
        expected_date: args.expected_date,
        shipping_address: args.shipping_address,
        notes: args.notes,
        project_id: args.project_id,
      }),
    }),
  },
  {
    name: "add_purchase_item",
    description:
      "Append a line item to a purchase order. The order's subtotal and total are recalculated automatically. Link the line to an inventory item so receive_purchase can raise stock for it.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the purchase order" },
        description: { type: "string" },
        qty: { type: "number" },
        unit_price: { type: "number" },
        item_id: {
          type: "string",
          description: "UUID of the inventory item this line restocks. Required for receive_purchase to update stock automatically.",
        },
        discount_pct: { type: "number", description: "Percentage discount on this line, e.g. 10 for 10%" },
        tax_rate: { type: "number", description: "Percentage, e.g. 6 for 6%" },
      },
      required: ["id", "description", "qty", "unit_price"],
    },
    argAliases: { item_id: ["inventory_item_id"] },
    scope: "purchases.write",
    method: "POST",
    build: (args) => {
      const { id } = args;
      return {
        path: `/api/purchases/${id}/items`,
        body: compact({
          description: args.description,
          qty: args.qty,
          unit_price: args.unit_price,
          // The column is `item_id`; `inventory_item_id` was being dropped.
          item_id: pick(args, "item_id", "inventory_item_id"),
          discount_pct: args.discount_pct,
          tax_rate: args.tax_rate,
        }),
      };
    },
  },
  {
    name: "receive_purchase",
    description:
      "Record a goods receipt (GRN) against a purchase order. Each line increments the PO item's received quantity and, when the item is linked to inventory, raises stock and recalculates weighted average cost. The PO moves to 'partially_received' or 'received' automatically. Call list_purchase_items first to get the line item ids.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the purchase order" },
        lines: {
          type: "array",
          description: "Goods actually received. At least one line is required.",
          items: {
            type: "object",
            properties: {
              item_id: { type: "string", description: "UUID of the purchase_order_items row being received" },
              qty_received: { type: "number", description: "Quantity received in this delivery (must be > 0)" },
              inventory_item_id: {
                type: "string",
                description: "Optional. Overrides the inventory item the PO line is linked to.",
              },
            },
            required: ["item_id", "qty_received"],
          },
        },
      },
      required: ["id", "lines"],
    },
    scope: "purchases.write",
    method: "POST",
    build: (args) => {
      const { id } = args;
      const raw = Array.isArray(args.lines) ? args.lines : [];
      const lines = raw.map((entry) => {
        const line = (entry ?? {}) as Record<string, unknown>;
        return compact({
          item_id: pick(line, "item_id", "id", "purchase_order_item_id"),
          qty_received: Number(pick(line, "qty_received", "qty", "quantity") ?? 0),
          inventory_item_id: line.inventory_item_id,
        });
      });
      return { path: `/api/purchases/${id}/receive`, body: { lines } };
    },
  },
  {
    name: "list_purchase_items",
    description:
      "List the line items on a purchase order, including ordered vs already-received quantities. Use this to get the item ids that receive_purchase needs.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "UUID of the purchase order" } },
      required: ["id"],
    },
    scope: "purchases.read",
    method: "GET",
    build: (args) => ({ path: `/api/purchases/${args.id}/items` }),
  },

  {
    name: "update_supplier",
    description: "Update a supplier's details.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        name: { type: "string" },
        code: { type: "string" },
        contact_name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        website: { type: "string" },
        currency: { type: "string", description: "Purchase orders inherit this" },
        payment_terms: { type: "string", description: "e.g. NET30" },
        credit_limit: { type: "number" },
        lead_time_days: { type: "number" },
        category: { type: "string" },
        tax_id: { type: "string" },
        address: { type: "string" },
        city: { type: "string" },
        country: { type: "string" },
        postal_code: { type: "string" },
        bank_account: { type: "string" },
        is_active: { type: "boolean" },
        notes: { type: "string" },
      },
      required: ["id"],
    },
    scope: "suppliers.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/suppliers/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_supplier",
    description: "Delete a supplier. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "suppliers.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/suppliers/${args.id}` }),
  },
  {
    name: "update_purchase",
    description: "Edit a purchase order's own fields. Totals come from its line items.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        supplier_id: { type: "string" },
        po_number: { type: "string" },
        status: { type: "string", enum: ["draft", "sent", "confirmed", "partially_received", "received", "cancelled"] },
        currency: { type: "string" },
        order_date: { type: "string", description: "YYYY-MM-DD" },
        expected_date: { type: "string", description: "YYYY-MM-DD" },
        shipping_address: { type: "string" },
        freight_charges: { type: "number" },
        notes: { type: "string" },
        project_id: { type: "string" },
      },
      required: ["id"],
    },
    scope: "purchases.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/purchases/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_purchase",
    description: "Delete a purchase order and its line items. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "purchases.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/purchases/${args.id}` }),
  },
  {
    name: "update_purchase_item",
    description: "Edit a line item on a purchase order. The order's totals are recalculated.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the purchase order" },
        item_id: { type: "string", description: "UUID of the line item" },
        description: { type: "string" },
        qty: { type: "number" },
        unit_price: { type: "number" },
        discount_pct: { type: "number" },
        tax_rate: { type: "number" },
      },
      required: ["id", "item_id"],
    },
    scope: "purchases.write",
    method: "PATCH",
    build: (args) => {
      const { id, item_id, ...rest } = args;
      return { path: `/api/purchases/${id}/items/${item_id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_purchase_item",
    description:
      "Remove a single line item from a purchase order. " + DELETE_WARNING,
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the purchase order" },
        item_id: { type: "string", description: "UUID of the line item to remove" },
      },
      required: ["id", "item_id"],
    },
    scope: "purchases.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/purchases/${args.id}/items/${args.item_id}` }),
  },

  // ─── HRM ─────────────────────────────────────────────────────
  {
    name: "list_employees",
    description: "List active employees. Filter by department_id or status.",
    inputSchema: {
      type: "object",
      properties: {
        department_id: { type: "string" },
        status: { type: "string", enum: ["active", "inactive", "terminated"] },
      },
    },
    scope: "hrm.read",
    method: "GET",
    build: (args) => ({
      path: "/api/hrm/employees",
      query: {
        department_id: args.department_id as string | undefined,
        status: args.status as string | undefined,
      },
    }),
  },
  {
    name: "create_employee",
    description:
      "Create a new employee record. The staff number (EMP-NNN) is generated server-side when omitted.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        position: { type: "string" },
        department_id: { type: "string" },
        employee_id: { type: "string", description: "Staff number. Auto-generated (EMP-NNN) when omitted." },
        join_date: { type: "string", description: "Start date, YYYY-MM-DD" },
        basic_salary: { type: "number", description: "Monthly gross — payroll runs derive statutory deductions from this." },
        employment_type: { type: "string", description: "e.g. full_time, part_time, contract" },
        status: { type: "string", description: "active | inactive. Only 'active' employees are included in payroll runs." },
        notes: { type: "string" },
      },
      required: ["name"],
    },
    argAliases: { join_date: ["hire_date", "start_date"] },
    scope: "hrm.write",
    method: "POST",
    build: (args) => ({
      path: "/api/hrm/employees",
      body: compact({
        name: args.name,
        email: args.email,
        phone: args.phone,
        position: args.position,
        department_id: args.department_id,
        employee_id: args.employee_id,
        // The column is `join_date`; `hire_date` was the schema's original name.
        join_date: pick(args, "join_date", "hire_date", "start_date"),
        basic_salary: args.basic_salary,
        employment_type: args.employment_type,
        status: args.status,
        notes: args.notes,
      }),
    }),
  },
  {
    name: "create_department",
    description: "Create a department. Only the name is stored — in a one-person company the owner heads every department.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
    },
    scope: "hrm.write",
    method: "POST",
    build: (args) => ({ path: "/api/hrm/departments", body: { name: args.name } }),
  },
  {
    name: "update_department",
    description: "Rename a department.",
    inputSchema: {
      type: "object",
      properties: { id: idArg, name: { type: "string" } },
      required: ["id", "name"],
    },
    scope: "hrm.write",
    method: "PATCH",
    build: (args) => ({ path: `/api/hrm/departments/${args.id}`, body: { name: args.name } }),
  },
  {
    name: "delete_department",
    description:
      "Delete a department. Employees assigned to it are kept but left without a department — the response says how many. " +
      DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "hrm.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/hrm/departments/${args.id}` }),
  },
  {
    name: "list_departments",
    description: "List company departments.",
    inputSchema: { type: "object", properties: {} },
    scope: "hrm.read",
    method: "GET",
    build: () => ({ path: "/api/hrm/departments" }),
  },
  {
    name: "list_leave_requests",
    description: "List leave requests. Filter by employee_id or status.",
    inputSchema: {
      type: "object",
      properties: {
        employee_id: { type: "string" },
        status: { type: "string", enum: ["pending", "approved", "rejected"] },
      },
    },
    scope: "hrm.read",
    method: "GET",
    build: (args) => ({
      path: "/api/hrm/leave",
      query: {
        employee_id: args.employee_id as string | undefined,
        status: args.status as string | undefined,
      },
    }),
  },
  {
    name: "create_leave_request",
    description:
      "Record leave for an employee. OPC runs a solo/no-approver workflow: entries are created as 'approved' and the leave balance is deducted immediately (unless the workspace has turned auto_leave_deduct off). The day count is recalculated server-side, excluding weekends and the workspace country's public holidays. Use decide_leave_request only to cancel or correct an entry.",
    inputSchema: {
      type: "object",
      properties: {
        employee_id: idArg,
        leave_type: { type: "string", description: "annual|sick|unpaid|maternity|paternity" },
        start_date: { type: "string", description: "YYYY-MM-DD" },
        end_date: { type: "string", description: "YYYY-MM-DD" },
        reason: { type: "string" },
      },
      required: ["employee_id", "leave_type", "start_date", "end_date"],
    },
    scope: "hrm.write",
    method: "POST",
    build: (args) => ({ path: "/api/hrm/leave", body: args }),
  },
  {
    name: "decide_leave_request",
    description:
      "Change a leave entry's status. OPC records leave as already approved, so in practice this is used to cancel an entry — cancelling refunds the deducted balance. There is no free-text decision note; the leave_requests table stores only the employee's own `reason`.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        status: { type: "string", enum: ["approved", "cancelled", "rejected"] },
        reason: { type: "string", description: "Updates the entry's reason text." },
      },
      required: ["id", "status"],
    },
    scope: "hrm.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/hrm/leave/${id}`, body: compact(rest) };
    },
  },
  {
    name: "list_attendance",
    description: "List attendance records. Filter by employee_id or specific date.",
    inputSchema: {
      type: "object",
      properties: {
        employee_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
      },
    },
    scope: "hrm.read",
    method: "GET",
    build: (args) => ({
      path: "/api/hrm/attendance",
      query: {
        employee_id: args.employee_id as string | undefined,
        date: args.date as string | undefined,
      },
    }),
  },

  {
    name: "update_employee",
    description: "Update an employee record.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        position: { type: "string" },
        department_id: { type: "string" },
        employee_id: { type: "string", description: "Staff number" },
        join_date: { type: "string", description: "YYYY-MM-DD" },
        basic_salary: { type: "number" },
        employment_type: { type: "string" },
        status: { type: "string", description: "active | inactive. Only active employees are included in payroll runs." },
        bank_name: { type: "string" },
        bank_account: { type: "string" },
        ic_number: { type: "string" },
        tax_id: { type: "string" },
        emergency_contact: { type: "string" },
        emergency_phone: { type: "string" },
        notes: { type: "string" },
      },
      required: ["id"],
    },
    scope: "hrm.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/hrm/employees/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_employee",
    description: "Delete an employee record. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "hrm.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/hrm/employees/${args.id}` }),
  },
  {
    name: "delete_leave_request",
    description: "Delete a leave entry. The deducted leave balance is refunded automatically. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "hrm.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/hrm/leave/${args.id}` }),
  },

  {
    name: "list_pay_components",
    description:
      "List an employee's standing allowances and incentives. These are folded into every payroll run whose period they cover.",
    inputSchema: {
      type: "object",
      properties: {
        employee_id: { type: "string", description: "UUID of the employee" },
        kind: { type: "string", enum: ["allowance", "incentive"] },
        active_only: { type: "boolean", description: "Exclude components that have been switched off" },
      },
      required: ["employee_id"],
    },
    scope: "hrm.read",
    method: "GET",
    build: (args) => ({
      path: `/api/hrm/employees/${args.employee_id}/pay-components`,
      query: {
        kind: args.kind as string | undefined,
        active_only: args.active_only as boolean | undefined,
      },
    }),
  },
  {
    name: "create_pay_component",
    description:
      "Add a recurring allowance or a one-off incentive to an employee. Recurring components are paid on every payroll run whose period falls inside the effective window; one-off components (recurring=false) are paid once and then locked. Amounts are added to gross before statutory deductions are calculated.",
    inputSchema: {
      type: "object",
      properties: {
        employee_id: { type: "string", description: "UUID of the employee" },
        kind: {
          type: "string",
          enum: ["allowance", "incentive"],
          description: "allowance = ongoing entitlement (travel, phone); incentive = performance pay or bonus. Defaults to allowance.",
        },
        label: { type: "string", description: "What it is, e.g. 'Travel allowance' or 'Q3 sales incentive'" },
        amount: { type: "number", description: "Amount per payroll run, in the workspace currency" },
        recurring: {
          type: "boolean",
          description: "true (default) = every run in the effective window; false = pay once, then lock the component.",
        },
        effective_from: { type: "string", description: "YYYY-MM-DD. Omit for 'applies immediately'." },
        effective_to: { type: "string", description: "YYYY-MM-DD. Omit for 'no end date'." },
        notes: { type: "string" },
      },
      required: ["employee_id", "label", "amount"],
    },
    scope: "hrm.write",
    method: "POST",
    build: (args) => {
      const { employee_id } = args;
      return {
        path: `/api/hrm/employees/${employee_id}/pay-components`,
        body: compact({
          kind: args.kind,
          label: args.label,
          amount: args.amount,
          recurring: args.recurring,
          effective_from: args.effective_from,
          effective_to: args.effective_to,
          notes: args.notes,
        }),
      };
    },
  },
  {
    name: "update_pay_component",
    description:
      "Change an allowance or incentive — its amount, effective dates, or switch it off with is_active=false. A one-off that has already been paid through a payroll run is locked and cannot be edited.",
    inputSchema: {
      type: "object",
      properties: {
        employee_id: { type: "string", description: "UUID of the employee" },
        component_id: { type: "string", description: "UUID of the pay component" },
        kind: { type: "string", enum: ["allowance", "incentive"] },
        label: { type: "string" },
        amount: { type: "number" },
        recurring: { type: "boolean" },
        effective_from: { type: "string", description: "YYYY-MM-DD" },
        effective_to: { type: "string", description: "YYYY-MM-DD" },
        is_active: { type: "boolean", description: "false stops it being paid on future runs without deleting the history." },
        notes: { type: "string" },
      },
      required: ["employee_id", "component_id"],
    },
    scope: "hrm.write",
    method: "PATCH",
    build: (args) => {
      const { employee_id, component_id } = args;
      return {
        path: `/api/hrm/employees/${employee_id}/pay-components/${component_id}`,
        body: compact({
          kind: args.kind,
          label: args.label,
          amount: args.amount,
          recurring: args.recurring,
          effective_from: args.effective_from,
          effective_to: args.effective_to,
          is_active: args.is_active,
          notes: args.notes,
        }),
      };
    },
  },
  {
    name: "delete_pay_component",
    description:
      "Delete an allowance or incentive. A one-off that has already been paid cannot be deleted — switch it off with update_pay_component instead, or delete the payroll run to reverse the payment. " +
      DELETE_WARNING,
    inputSchema: {
      type: "object",
      properties: {
        employee_id: { type: "string", description: "UUID of the employee" },
        component_id: { type: "string", description: "UUID of the pay component" },
      },
      required: ["employee_id", "component_id"],
    },
    scope: "hrm.write",
    method: "DELETE",
    build: (args) => ({
      path: `/api/hrm/employees/${args.employee_id}/pay-components/${args.component_id}`,
    }),
  },

  // ─── Payroll ─────────────────────────────────────────────────
  {
    name: "create_attendance",
    description: "Record an attendance entry for an employee on a given date.",
    inputSchema: {
      type: "object",
      properties: {
        employee_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
        clock_in: { type: "string", description: "HH:MM or HH:MM:SS" },
        clock_out: { type: "string", description: "HH:MM or HH:MM:SS" },
        status: { type: "string", description: "e.g. present, absent, late, half_day" },
        notes: { type: "string" },
      },
      required: ["employee_id", "date"],
    },
    scope: "hrm.write",
    method: "POST",
    build: (args) => ({ path: "/api/hrm/attendance", body: compact(args) }),
  },

  // ─── Payroll ─────────────────────────────────────────────────
  {
    name: "list_payroll_runs",
    description: "List payroll runs (pay periods).",
    inputSchema: { type: "object", properties: {} },
    scope: "payroll.read",
    method: "GET",
    build: () => ({ path: "/api/payroll/runs" }),
  },
  {
    name: "create_payroll_run",
    description:
      "Create a draft payroll run for a pay period. Every active employee is added as a line item with statutory deductions calculated for the workspace country, and payroll-mode expense claims are folded in as allowances.",
    inputSchema: {
      type: "object",
      properties: {
        period_start: { type: "string", description: "First day of the pay period, YYYY-MM-DD" },
        period_end: { type: "string", description: "Last day of the pay period, YYYY-MM-DD" },
        pay_period: {
          type: "string",
          description:
            "Convenience alternative to period_start/period_end: a calendar month as YYYY-MM, expanded to that month's first and last day.",
        },
        run_date: { type: "string", description: "Payment date, YYYY-MM-DD" },
        notes: { type: "string" },
      },
    },
    scope: "payroll.write",
    method: "POST",
    build: (args) => {
      let periodStart = args.period_start as string | undefined;
      let periodEnd = args.period_end as string | undefined;

      // `pay_period` (YYYY-MM) is the shape models reach for first. Expand it to
      // the month's real bounds — payroll_runs stores two NOT NULL dates.
      const payPeriod = args.pay_period as string | undefined;
      if ((!periodStart || !periodEnd) && typeof payPeriod === "string") {
        const match = /^(\d{4})-(\d{2})$/.exec(payPeriod.trim());
        if (match) {
          const year = Number(match[1]);
          const month = Number(match[2]);
          const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
          periodStart = periodStart ?? `${match[1]}-${match[2]}-01`;
          periodEnd = periodEnd ?? `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`;
        }
      }

      return {
        path: "/api/payroll/runs",
        body: compact({
          period_start: periodStart,
          period_end: periodEnd,
          run_date: args.run_date,
          notes: args.notes,
        }),
      };
    },
  },
  {
    name: "list_payroll_items",
    description: "List individual payroll line items for a specific run.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "payroll.read",
    method: "GET",
    build: (args) => ({ path: `/api/payroll/runs/${args.id}/items` }),
  },

  {
    name: "update_payroll_run",
    description: "Update a payroll run — set status to 'completed' to finalise it, which recalculates its totals from the line items.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        status: { type: "string", enum: ["draft", "processing", "completed", "cancelled"] },
        run_date: { type: "string", description: "YYYY-MM-DD" },
        notes: { type: "string" },
      },
      required: ["id"],
    },
    scope: "payroll.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/payroll/runs/${id}`, body: compact(rest) };
    },
  },
  {
    name: "update_payroll_item",
    description:
      "Adjust one employee's line on a payroll run — basic salary, overtime or allowances for that period only. Gross, statutory deductions and net pay are recalculated from the three. To change an allowance permanently, edit the employee's pay component instead.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the payroll run" },
        item_id: { type: "string", description: "UUID of the payroll line item" },
        basic_salary: { type: "number" },
        overtime: { type: "number" },
        allowances: { type: "number", description: "Total allowances for this run" },
        other_deductions: { type: "number" },
      },
      required: ["id", "item_id"],
    },
    scope: "payroll.write",
    method: "PATCH",
    build: (args) => {
      const { id, item_id, ...rest } = args;
      // The route identifies the row by `itemId` in the body, not the path.
      return { path: `/api/payroll/runs/${id}/items`, body: compact({ itemId: item_id, ...rest }) };
    },
  },
  {
    name: "delete_payroll_run",
    description:
      "Delete a payroll run and all of its line items. Expense claims that were folded into this run are returned to draft so they are not treated as paid. " +
      DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "payroll.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/payroll/runs/${args.id}` }),
  },

  // ─── Projects ────────────────────────────────────────────────
  {
    name: "list_projects",
    description: "List projects. Filter by status (active|completed|on_hold).",
    inputSchema: {
      type: "object",
      properties: { status: { type: "string" } },
    },
    scope: "projects.read",
    method: "GET",
    build: (args) => ({
      path: "/api/projects",
      query: { status: args.status as string | undefined },
    }),
  },
  {
    name: "create_project",
    description: "Create a new project. The project number (PRJ-YYYY-NNN) is generated server-side.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Project name" },
        description: { type: "string" },
        contact_id: { type: "string" },
        sales_order_id: { type: "string" },
        budget: { type: "number", description: "Estimated budget — stored as budget_estimated" },
        currency: { type: "string", description: "ISO-4217 code. Defaults to MYR." },
        priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
        start_date: { type: "string", description: "YYYY-MM-DD" },
        target_end_date: { type: "string", description: "YYYY-MM-DD" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["title"],
    },
    argAliases: { title: ["name"] },
    scope: "projects.write",
    method: "POST",
    build: (args) => ({
      path: "/api/projects",
      body: compact({
        // `name` was the schema's original (wrong) name for the title column.
        title: pick(args, "title", "name"),
        description: args.description,
        contact_id: args.contact_id,
        sales_order_id: args.sales_order_id,
        // The column is `budget_estimated`; `budget` alone was silently dropped.
        budget_estimated: pick(args, "budget_estimated", "budget"),
        currency: args.currency,
        priority: args.priority,
        start_date: args.start_date,
        target_end_date: args.target_end_date,
        tags: args.tags,
      }),
    }),
  },
  {
    name: "list_project_tasks",
    description: "List tasks belonging to a project.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "projects.read",
    method: "GET",
    build: (args) => ({ path: `/api/projects/${args.id}/tasks` }),
  },
  {
    name: "list_project_milestones",
    description: "List milestones for a project.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "projects.read",
    method: "GET",
    build: (args) => ({ path: `/api/projects/${args.id}/milestones` }),
  },
  {
    name: "create_project_task",
    description: "Add a task to a project.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the project" },
        title: { type: "string" },
        description: { type: "string" },
        milestone_id: { type: "string" },
        priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
        status: { type: "string", enum: ["todo", "in_progress", "review", "done"] },
        assignee_employee_id: { type: "string" },
        assignee_contact_id: { type: "string" },
        start_date: { type: "string", description: "YYYY-MM-DD" },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        estimated_hours: { type: "number" },
        parent_task_id: { type: "string", description: "For sub-tasks" },
      },
      required: ["id", "title"],
    },
    scope: "projects.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/projects/${id}/tasks`, body: compact(rest) };
    },
  },
  {
    name: "create_project_milestone",
    description: "Add a milestone to a project.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the project" },
        title: { type: "string" },
        description: { type: "string" },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        sort_order: { type: "number" },
      },
      required: ["id", "title"],
    },
    scope: "projects.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/projects/${id}/milestones`, body: compact(rest) };
    },
  },
  {
    name: "update_project_milestone",
    description: "Edit a milestone, or mark it done by setting completed_at.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the project" },
        milestone_id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        completed_at: { type: "string", description: "ISO 8601 timestamp; set to mark the milestone complete" },
        sort_order: { type: "number" },
      },
      required: ["id", "milestone_id"],
    },
    scope: "projects.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      // The route reads `milestone_id` from the body, not the path.
      return { path: `/api/projects/${id}/milestones`, body: compact(rest) };
    },
  },
  {
    name: "create_project_time_entry",
    description: "Log time against a project, optionally against one of its tasks.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "UUID of the project" },
        hours: { type: "number" },
        entry_date: { type: "string", description: "YYYY-MM-DD" },
        task_id: { type: "string" },
        employee_id: { type: "string" },
        description: { type: "string" },
        billable: { type: "boolean" },
      },
      required: ["id", "hours"],
    },
    scope: "projects.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/projects/${id}/time-entries`, body: compact(rest) };
    },
  },
  {
    name: "get_project_costing",
    description: "Cost breakdown for a project — budget vs actual, cost items, linked jobs/quotes/invoices.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "projects.read",
    method: "GET",
    build: (args) => ({ path: `/api/projects/${args.id}/costing` }),
  },
  {
    name: "list_project_time_entries",
    description: "List time entries logged against a project.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "projects.read",
    method: "GET",
    build: (args) => ({ path: `/api/projects/${args.id}/time-entries` }),
  },

  {
    name: "update_project",
    description: "Update a project — status, progress, dates or budget.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        title: { type: "string" },
        description: { type: "string" },
        status: { type: "string", enum: ["planning", "active", "on_hold", "completed", "cancelled"] },
        priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
        progress: { type: "number", description: "Percent complete, 0-100" },
        contact_id: { type: "string" },
        sales_order_id: { type: "string" },
        budget_estimated: { type: "number" },
        budget_actual: { type: "number" },
        currency: { type: "string" },
        start_date: { type: "string", description: "YYYY-MM-DD" },
        target_end_date: { type: "string", description: "YYYY-MM-DD" },
        actual_end_date: { type: "string", description: "YYYY-MM-DD" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["id"],
    },
    scope: "projects.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/projects/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_project",
    description: "Delete a project along with its tasks, milestones and time entries. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "projects.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/projects/${args.id}` }),
  },

  // ─── Documents ───────────────────────────────────────────────
  {
    name: "list_documents",
    description: "List documents. Filter by category, contact_id, or search term.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string" },
        contact_id: { type: "string" },
        search: { type: "string" },
        page: { type: "number" },
        limit: { type: "number" },
      },
    },
    scope: "documents.read",
    method: "GET",
    build: (args) => ({
      path: "/api/documents",
      query: {
        category: args.category as string | undefined,
        contact_id: args.contact_id as string | undefined,
        search: args.search as string | undefined,
        page: args.page as number | undefined,
        limit: args.limit as number | undefined,
      },
    }),
  },
  {
    name: "create_document_upload_url",
    description:
      "Step 1 of adding a document: get a signed URL to upload a file to. PUT the file bytes to the returned signed_url with an ordinary HTTP client, then call create_document with the returned storage_path. File bytes never pass through this tool.",
    inputSchema: {
      type: "object",
      properties: {
        filename: { type: "string", description: "Original file name, e.g. 'invoice-2026-03.pdf'" },
        category: {
          type: "string",
          enum: ["receipt", "customer_invoice", "supplier_invoice", "contract", "quotation",
                 "purchase_order", "delivery_order", "report", "certificate", "other"],
        },
      },
      required: ["filename"],
    },
    scope: "documents.write",
    method: "POST",
    build: (args) => ({
      path: "/api/documents/upload-url",
      body: compact({ filename: args.filename, category: args.category }),
    }),
  },
  {
    name: "create_document",
    description:
      "Step 2 of adding a document: register a file that has already been uploaded to storage. Requires the storage_path returned by create_document_upload_url. Optionally link it to a contact, deal, supplier, order, purchase or claim.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Display name for the document" },
        storage_path: { type: "string", description: "From create_document_upload_url" },
        description: { type: "string" },
        category: {
          type: "string",
          enum: ["receipt", "customer_invoice", "supplier_invoice", "contract", "quotation",
                 "purchase_order", "delivery_order", "report", "certificate", "other"],
        },
        tags: { type: "array", items: { type: "string" } },
        file_type: { type: "string", description: "MIME type, e.g. application/pdf" },
        size_bytes: { type: "number" },
        folder_id: { type: "string" },
        contact_id: { type: "string" },
        deal_id: { type: "string" },
        lead_id: { type: "string" },
        supplier_id: { type: "string" },
        order_id: { type: "string" },
        purchase_id: { type: "string" },
        claim_id: { type: "string" },
      },
      required: ["name", "storage_path"],
    },
    scope: "documents.write",
    method: "POST",
    build: (args) => ({ path: "/api/documents", body: compact(args) }),
  },
  {
    name: "get_document",
    description: "Get a single document's metadata + signed download URL (1h expiry).",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "documents.read",
    method: "GET",
    build: (args) => ({ path: `/api/documents/${args.id}` }),
  },
  {
    name: "update_document",
    description: "Update document metadata (rename, recategorize, retag).",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        name: { type: "string" },
        doc_category: { type: "string" },
        description: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        folder_id: { type: "string" },
      },
      required: ["id"],
    },
    scope: "documents.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/documents/${id}`, body: rest };
    },
  },
  {
    name: "delete_document",
    description: "Delete a document and its underlying storage file.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "documents.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/documents/${args.id}` }),
  },

  // ─── Leads ───────────────────────────────────────────────────
  {
    name: "list_leads",
    description: "List leads. Filter by status, source, or search query (?q=).",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string" },
        status: { type: "string" },
        source: { type: "string" },
      },
    },
    scope: "leads.read",
    method: "GET",
    build: (args) => ({
      path: "/api/leads",
      query: {
        q: args.q as string | undefined,
        status: args.status as string | undefined,
        source: args.source as string | undefined,
      },
    }),
  },
  {
    name: "create_lead",
    description: "Create a new lead.",
    inputSchema: {
      type: "object",
      properties: {
        first_name: { type: "string" },
        last_name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        company: { type: "string" },
        source: { type: "string" },
        status: { type: "string" },
        score: { type: "number", description: "Lead score, higher is hotter" },
        notes: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        contact_id: { type: "string", description: "Link the lead to an existing CRM contact" },
        assigned_to: { type: "string", description: "UUID of the owning user" },
      },
      required: ["first_name"],
    },
    scope: "leads.write",
    method: "POST",
    build: (args) => ({ path: "/api/leads", body: args }),
  },
  {
    name: "update_lead",
    description:
      "Update a lead. Any field left out is untouched — use this to enrich a lead as you learn more, not only to move its status.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        first_name: { type: "string" },
        last_name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        company: { type: "string" },
        source: { type: "string", description: "Where the lead came from, e.g. referral, website, trade show" },
        status: { type: "string", description: "e.g. new, contacted, qualified, unqualified, converted" },
        score: { type: "number", description: "Lead score, higher is hotter" },
        notes: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        contact_id: { type: "string", description: "Link the lead to an existing CRM contact" },
        assigned_to: { type: "string", description: "UUID of the owning user" },
      },
      required: ["id"],
    },
    scope: "leads.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/leads/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_lead",
    description: "Delete a lead. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "leads.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/leads/${args.id}` }),
  },

  // ─── Deals ───────────────────────────────────────────────────
  {
    name: "list_pipeline_stages",
    description:
      "List the workspace's own pipeline stages for leads, deals or sales orders. These are user-defined in Settings → Pipeline — use them when the built-in statuses do not describe how this business works.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["lead", "deal", "sales_order"] },
      },
    },
    scope: "deals.read",
    method: "GET",
    build: (args) => ({
      path: "/api/pipelines/stages",
      query: { type: args.type as string | undefined },
    }),
  },
  {
    name: "list_deals",
    description:
      "List deals in the sales pipeline. Filter by pipeline stage id, status (open|won|lost) or a search term matched against title and notes.",
    inputSchema: {
      type: "object",
      properties: {
        stage_id: { type: "string", description: "Pipeline stage UUID" },
        status: { type: "string", enum: ["open", "won", "lost"] },
        search: { type: "string" },
        limit: { type: "number" },
      },
    },
    scope: "deals.read",
    method: "GET",
    build: (args) => ({
      path: "/api/deals",
      query: {
        stage_id: pick(args, "stage_id", "stage") as string | undefined,
        status: args.status as string | undefined,
        q: pick(args, "search", "q") as string | undefined,
        limit: args.limit as number | undefined,
      },
    }),
  },
  {
    name: "create_deal",
    description:
      "Create a deal in the sales pipeline. When no stage is given the deal lands in the first stage of the default deal pipeline.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        value: { type: "number" },
        currency: { type: "string" },
        stage: {
          type: "string",
          description:
            "Stage name (e.g. 'Qualified') or stage UUID. Resolved against the workspace's deal pipeline; omit to use the first stage.",
        },
        status: { type: "string", enum: ["open", "won", "lost"] },
        probability: { type: "number", description: "0-100" },
        contact_id: { type: "string" },
        expected_close_date: { type: "string", description: "YYYY-MM-DD" },
        notes: { type: "string" },
        description: { type: "string" },
      },
      required: ["title"],
    },
    scope: "deals.write",
    method: "POST",
    build: (args) => ({
      path: "/api/deals",
      body: compact({
        title: args.title,
        value: args.value,
        currency: args.currency,
        stage: pick(args, "stage", "stage_name"),
        stage_id: args.stage_id,
        status: args.status,
        probability: args.probability,
        contact_id: args.contact_id,
        expected_close_date: args.expected_close_date,
        notes: args.notes,
        description: args.description,
      }),
    }),
  },

  {
    name: "update_deal",
    description: "Update a deal — move it between pipeline stages, revise the value, or mark it won/lost.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        title: { type: "string" },
        value: { type: "number" },
        currency: { type: "string" },
        stage: { type: "string", description: "Stage name or UUID" },
        status: { type: "string", enum: ["open", "won", "lost"] },
        probability: { type: "number", description: "0-100" },
        expected_close_date: { type: "string", description: "YYYY-MM-DD" },
        notes: { type: "string" },
        description: { type: "string" },
        contact_id: { type: "string" },
        pipeline_id: { type: "string", description: "Move the deal to a different pipeline" },
      },
      required: ["id"],
    },
    scope: "deals.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/deals/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_deal",
    description: "Delete a deal. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "deals.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/deals/${args.id}` }),
  },

  // ─── Activities ──────────────────────────────────────────────
  {
    name: "list_activities",
    description:
      "List activities (tasks, calls, emails, meetings). Filter by type, status, related contact or deal.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["task", "call", "email", "meeting"] },
        status: { type: "string", enum: ["pending", "completed"], description: "Activities track status, not a boolean 'completed' flag." },
        contact_id: { type: "string" },
        deal_id: { type: "string" },
        limit: { type: "number" },
      },
    },
    scope: "activities.read",
    method: "GET",
    build: (args) => {
      // `completed: true|false` was the old (non-existent) filter — translate it.
      let status = args.status as string | undefined;
      if (status === undefined && typeof args.completed === "boolean") {
        status = args.completed ? "completed" : "pending";
      }
      return {
        path: "/api/activities",
        query: {
          type: args.type as string | undefined,
          status,
          contact_id: args.contact_id as string | undefined,
          deal_id: args.deal_id as string | undefined,
          limit: args.limit as number | undefined,
        },
      };
    },
  },
  {
    name: "create_activity",
    description: "Create an activity (task, call, email or meeting). Starts as 'pending'.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["task", "call", "email", "meeting"] },
        title: { type: "string" },
        description: { type: "string" },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        scheduled_at: { type: "string", description: "ISO 8601 timestamp, for calls and meetings" },
        priority: { type: "string", enum: ["low", "medium", "high"] },
        contact_id: { type: "string" },
        deal_id: { type: "string" },
      },
      required: ["type", "title"],
    },
    scope: "activities.write",
    method: "POST",
    build: (args) => ({
      path: "/api/activities",
      body: compact({
        type: args.type,
        title: args.title,
        description: args.description,
        due_date: args.due_date,
        scheduled_at: args.scheduled_at,
        priority: args.priority,
        contact_id: args.contact_id,
        deal_id: args.deal_id,
      }),
    }),
  },
  {
    name: "complete_activity",
    description: "Mark an activity as complete. Returns the updated activity row.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "activities.write",
    method: "POST",
    build: (args) => ({ path: `/api/activities/${args.id}/complete`, body: {} }),
  },

  {
    name: "update_activity",
    description: "Update an activity — reschedule it, change its priority, or edit its details. Use complete_activity to mark it done.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        title: { type: "string" },
        type: { type: "string", enum: ["task", "call", "email", "meeting"] },
        description: { type: "string" },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        scheduled_at: { type: "string", description: "ISO 8601 timestamp" },
        priority: { type: "string", enum: ["low", "medium", "high"] },
        status: { type: "string", enum: ["pending", "completed"] },
        contact_id: { type: "string" },
        deal_id: { type: "string" },
      },
      required: ["id"],
    },
    scope: "activities.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/activities/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_activity",
    description: "Delete an activity. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "activities.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/activities/${args.id}` }),
  },

  // ─── Notes ───────────────────────────────────────────────────
  {
    name: "list_notes",
    description: "List notes. Filter by search term or related contact.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string" },
        contact_id: { type: "string" },
      },
    },
    scope: "notes.read",
    method: "GET",
    build: (args) => ({
      path: "/api/notes",
      query: {
        search: args.search as string | undefined,
        contact_id: args.contact_id as string | undefined,
      },
    }),
  },
  {
    name: "create_note",
    description:
      "Create a freeform note, optionally linked to a contact, lead or deal. Notes are embedded for semantic search automatically.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "The note text. The notes table has no separate title column — put everything here." },
        contact_id: { type: "string" },
        lead_id: { type: "string" },
        deal_id: { type: "string" },
        note_type: { type: "string", description: "Free-form label, e.g. general, call, meeting. Defaults to 'general'." },
      },
      required: ["content"],
    },
    argAliases: { content: ["body", "text", "note"] },
    scope: "notes.write",
    method: "POST",
    build: (args) => {
      // `body` was the schema's original (wrong) name for this field; keep
      // accepting it so prompts written against the old schema still work.
      const content = pick(args, "content", "body", "text", "note");
      const title = args.title;
      return {
        path: "/api/notes",
        body: compact({
          content: title ? `${String(title)}\n\n${String(content ?? "")}`.trim() : content,
          contact_id: args.contact_id,
          lead_id: args.lead_id,
          deal_id: args.deal_id,
          note_type: args.note_type,
        }),
      };
    },
  },

  {
    name: "update_note",
    description: "Edit a note's text or what it is linked to.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        content: { type: "string" },
        note_type: { type: "string" },
        contact_id: { type: "string" },
      },
      required: ["id"],
    },
    scope: "notes.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/notes/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_note",
    description: "Delete a note. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "notes.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/notes/${args.id}` }),
  },

  // ─── Calendar ────────────────────────────────────────────────
  {
    name: "create_calendar",
    description: "Create a calendar to group events under.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        color: { type: "string", description: "Hex colour, e.g. #1a73e8" },
      },
      required: ["name"],
    },
    scope: "calendar.write",
    method: "POST",
    build: (args) => ({ path: "/api/calendars", body: compact(args) }),
  },
  {
    name: "list_calendar_events",
    description: "List calendar events in a date range (aggregated across all sources).",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "YYYY-MM-DD" },
        to: { type: "string", description: "YYYY-MM-DD" },
      },
    },
    scope: "calendar.read",
    method: "GET",
    build: (args) => ({
      path: "/api/calendar/events",
      query: {
        from: args.from as string | undefined,
        to: args.to as string | undefined,
      },
    }),
  },
  {
    name: "create_calendar_event",
    description: "Create an event on one of the user's calendars (defaults to 'My Calendar').",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        start_at: { type: "string", description: "ISO 8601" },
        end_at: { type: "string", description: "ISO 8601" },
        all_day: { type: "boolean" },
        location: { type: "string" },
        calendar_id: { type: "string" },
      },
      required: ["title", "start_at"],
    },
    scope: "calendar.write",
    method: "POST",
    build: (args) => ({ path: "/api/calendars/events", body: args }),
  },
  {
    name: "list_user_calendars",
    description: "List the user's personal calendars (each with color & visibility).",
    inputSchema: { type: "object", properties: {} },
    scope: "calendar.read",
    method: "GET",
    build: () => ({ path: "/api/calendars" }),
  },

  {
    name: "update_calendar_event",
    description: "Reschedule or edit a calendar event.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        title: { type: "string" },
        description: { type: "string" },
        starts_at: { type: "string", description: "ISO 8601 timestamp" },
        ends_at: { type: "string", description: "ISO 8601 timestamp" },
        all_day: { type: "boolean" },
        location: { type: "string" },
        calendar_id: { type: "string" },
      },
      required: ["id"],
    },
    scope: "calendar.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/calendars/events/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_calendar_event",
    description: "Delete a calendar event. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "calendar.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/calendars/events/${args.id}` }),
  },

  // ─── Tax Compliance ──────────────────────────────────────────
  {
    name: "list_tax_invoices",
    description: "List tax / e-Invoices. Filter by status or country code.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string" },
        country_code: { type: "string", description: "ISO-3166-1 alpha-2 (e.g. MY, SG, ID)" },
      },
    },
    scope: "tax.read",
    method: "GET",
    build: (args) => ({
      path: "/api/tax-compliance/invoices",
      // The route's parameter is `country`; `country_code` was ignored.
      query: {
        status: args.status as string | undefined,
        country: pick(args, "country_code", "country") as string | undefined,
      },
    }),
  },
  {
    name: "create_tax_invoice",
    description:
      "Create a tax / e-Invoice. Totals are not derived here — pass subtotal, total_tax and total to match the lines. It is created as a draft; submit_tax_invoice then files it with the government portal.",
    inputSchema: {
      type: "object",
      properties: {
        country_code: { type: "string", description: "ISO-3166-1 alpha-2, e.g. MY" },
        tax_type: { type: "string", description: "e.g. SST, GST, VAT" },
        invoice_number: { type: "string" },
        invoice_type: { type: "string", enum: ["invoice", "credit_note", "debit_note", "refund_note", "self_billed"] },
        invoice_date: { type: "string", description: "YYYY-MM-DD" },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        source_type: { type: "string", enum: ["sales_order", "purchase_order", "manual", "service_job"] },
        source_id: { type: "string", description: "UUID of the source document" },
        buyer_name: { type: "string" },
        buyer_tin: { type: "string", description: "Buyer tax identification number" },
        buyer_email: { type: "string" },
        buyer_address: { type: "string" },
        seller_name: { type: "string" },
        seller_tin: { type: "string" },
        seller_address: { type: "string" },
        currency: { type: "string", description: "ISO-4217 code. Defaults to MYR." },
        exchange_rate: { type: "number" },
        subtotal: { type: "number" },
        total_tax: { type: "number" },
        total_discount: { type: "number" },
        total: { type: "number" },
        notes: { type: "string" },
        project_id: { type: "string" },
        lines: {
          type: "array",
          description: "Invoice lines. Each line carries its own computed amounts.",
          items: {
            type: "object",
            properties: {
              description: { type: "string" },
              qty: { type: "number" },
              unit_price: { type: "number" },
              tax_rate: { type: "number", description: "Percentage" },
              tax_amount: { type: "number" },
              subtotal: { type: "number" },
              total: { type: "number" },
              classification: { type: "string", description: "Country classification code" },
              tax_rate_code: { type: "string" },
              discount_pct: { type: "number" },
            },
            required: ["description", "qty", "unit_price", "tax_amount", "subtotal", "total"],
          },
        },
      },
      required: ["country_code", "tax_type", "invoice_number", "subtotal", "total_tax", "total", "lines"],
    },
    scope: "tax.write",
    method: "POST",
    build: (args) => ({ path: "/api/tax-compliance/invoices", body: compact(args) }),
  },
  {
    name: "update_tax_invoice",
    description:
      "Edit a tax invoice before submission. The government status fields (govt_uuid, govt_status and friends) are owned by the portal and cannot be set here.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        invoice_number: { type: "string" },
        invoice_date: { type: "string", description: "YYYY-MM-DD" },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        buyer_name: { type: "string" },
        buyer_tin: { type: "string" },
        buyer_email: { type: "string" },
        buyer_address: { type: "string" },
        seller_name: { type: "string" },
        seller_tin: { type: "string" },
        seller_address: { type: "string" },
        currency: { type: "string" },
        exchange_rate: { type: "number" },
        subtotal: { type: "number" },
        total_tax: { type: "number" },
        total_discount: { type: "number" },
        total: { type: "number" },
        notes: { type: "string" },
      },
      required: ["id"],
    },
    scope: "tax.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/tax-compliance/invoices/${id}`, body: compact(rest) };
    },
  },
  {
    name: "create_tax_rate",
    description: "Add a tax rate for a country.",
    inputSchema: {
      type: "object",
      properties: {
        country_code: { type: "string", description: "ISO-3166-1 alpha-2" },
        tax_type: { type: "string", description: "e.g. SST, GST, VAT" },
        rate: { type: "number", description: "Percentage, e.g. 6 for 6%" },
        code: { type: "string", description: "Rate code used on invoice lines" },
        description: { type: "string" },
        is_active: { type: "boolean" },
      },
      required: ["country_code", "rate"],
    },
    scope: "tax.write",
    method: "POST",
    build: (args) => ({ path: "/api/tax-compliance/rates", body: compact(args) }),
  },
  {
    name: "submit_tax_invoice",
    description: "Submit a created tax invoice to the relevant government e-Invoice portal.",
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "tax.write",
    method: "POST",
    annotations: {
      title: "Submit Tax Invoice to Government Portal",
      openWorldHint: true,
    },
    build: (args) => ({ path: `/api/tax-compliance/invoices/${args.id}/submit` }),
  },
  {
    name: "list_tax_rates",
    description: "Get tax rates for a country.",
    inputSchema: {
      type: "object",
      properties: { country: { type: "string", description: "ISO-3166-1 alpha-2" } },
    },
    scope: "tax.read",
    method: "GET",
    build: (args) => ({
      path: "/api/tax-compliance/rates",
      query: { country: args.country as string | undefined },
    }),
  },

  {
    name: "delete_tax_invoice",
    description: "Delete a tax / e-Invoice that has not been submitted to the government portal. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "tax.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/tax-compliance/invoices/${args.id}` }),
  },

  // ─── Returns & Claims ────────────────────────────────────────
  {
    name: "list_claims",
    description:
      "List returns and expense claims. claim_type customer/supplier are returns; employee are expense reimbursements. These are separately scoped — a token with only expenses.read may list employee claims but must pass claim_type=employee.",
    inputSchema: {
      type: "object",
      properties: {
        claim_type: { type: "string", enum: ["customer", "supplier", "employee"] },
        status: { type: "string" },
      },
    },
    scope: "claims.read",
    method: "GET",
    build: (args) => ({
      path: "/api/claims",
      query: {
        claim_type: args.claim_type as string | undefined,
        status: args.status as string | undefined,
      },
    }),
  },
  {
    name: "create_claim",
    description:
      "Create a return or an expense claim. claim_type customer/supplier is a return and needs returns.write; employee is an expense reimbursement and needs expenses.write (claims.write grants both). For employee claims, get a receipt URL first with create_document_upload_url, then pass it as receipt_image_url.",
    inputSchema: {
      type: "object",
      properties: {
        claim_type: { type: "string", enum: ["customer", "supplier", "employee"] },
        title: { type: "string" },
        claim_reason: { type: "string" },
        amount_claimed: { type: "number" },
        receipt_image_url: { type: "string", description: "Public or signed URL of the uploaded receipt image. Pass the storage URL returned after uploading the file." },
        merchant_name: { type: "string", description: "Name of the merchant / vendor on the receipt." },
        expense_date: { type: "string", description: "Date of the expense in ISO 8601 format (YYYY-MM-DD)." },
        expense_category: { type: "string", description: "Expense category (e.g. travel, meals, accommodation, software)." },
        description: { type: "string" },
        employee_id: { type: "string", description: "For employee expense claims" },
        contact_id: { type: "string", description: "For customer claims" },
        supplier_id: { type: "string", description: "For supplier claims" },
        claimant_name: { type: "string", description: "Who is claiming, when they are not an employee on file" },
        claimant_email: { type: "string" },
        currency: { type: "string", description: "ISO-4217 code" },
        project_id: { type: "string", description: "Bill the claim to a project" },
        reimbursement_method: {
          type: "string",
          enum: ["payroll", "direct"],
          description: "payroll (default) folds the claim into the employee's next payroll run; direct pays it out on its own.",
        },
        internal_notes: { type: "string", description: "Not shown to the claimant" },
        reference_type: { type: "string", description: "What the claim relates to, e.g. sales_order, purchase_order" },
        reference_id: { type: "string", description: "UUID of the related record" },
      },
      required: ["claim_type", "title"],
    },
    scope: "claims.write",
    method: "POST",
    build: (args) => ({ path: "/api/claims", body: args }),
  },
  {
    name: "transition_claim",
    description:
      "Close out a claim. OPC collapsed the old multi-step approval loop (nobody approves their own claims in a solo workspace), so a claim goes straight from draft to either 'settled' (paid/reimbursed — amount_approved defaults to amount_claimed) or 'cancelled'. Legacy claims sitting in submitted/under_review/approved can also be moved to those two states. Settled and cancelled claims are final.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        to_status: {
          type: "string",
          enum: ["settled", "cancelled"],
          description: "The only two destination states the workflow accepts.",
        },
        notes: { type: "string" },
      },
      required: ["id", "to_status"],
    },
    scope: "claims.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/claims/${id}/transition`, body: rest };
    },
  },
  {
    name: "settle_claim",
    description:
      "Settle an approved claim (refund / credit note / return-to-stock / replacement / write-off / reimbursement).",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        settlement_type: {
          type: "string",
          enum: [
            "refund",
            "credit_note",
            "return_to_stock",
            "replacement",
            "write_off",
            "reimbursement",
          ],
        },
        amount: { type: "number", description: "Defaults to the approved amount, or the claimed amount if none was set." },
        payment_method: { type: "string", description: "e.g. bank_transfer, cash, credit_note" },
        reference: { type: "string", description: "Payment or credit-note reference" },
        inventory_item_id: { type: "string", description: "For return_to_stock: the item being put back" },
        qty_returned: { type: "number", description: "For return_to_stock: how many units" },
        notes: { type: "string" },
      },
      required: ["id", "settlement_type"],
    },
    scope: "claims.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/claims/${id}/settle`, body: rest };
    },
  },

  {
    name: "update_claim",
    description: "Edit a claim while it is still editable. A settled or cancelled claim, or one already folded into a payroll run, is locked (HTTP 423).",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        title: { type: "string" },
        description: { type: "string" },
        claim_reason: { type: "string" },
        amount_claimed: { type: "number" },
        amount_approved: { type: "number" },
        currency: { type: "string" },
        claimant_name: { type: "string" },
        claimant_email: { type: "string" },
        contact_id: { type: "string" },
        supplier_id: { type: "string" },
        employee_id: { type: "string" },
        project_id: { type: "string" },
        merchant_name: { type: "string" },
        expense_date: { type: "string", description: "YYYY-MM-DD" },
        expense_category: { type: "string" },
        receipt_image_url: { type: "string" },
        reimbursement_method: { type: "string", enum: ["payroll", "direct"] },
        internal_notes: { type: "string" },
      },
      required: ["id"],
    },
    scope: "claims.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/claims/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_claim",
    description:
      "Delete a claim, along with its lines and attachments. Only claims still in draft can be deleted — once a claim is settled or cancelled the money has been accounted for, so cancel it instead of deleting. " +
      DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "claims.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/claims/${args.id}` }),
  },

  // ─── Agent Task Board (cowork layer) ─────────────────────────
  {
    name: "create_agent_task",
    description:
      "Create a task on the shared agent board so another AI agent (e.g. Codex) can pick it up. Use this to hand work off between Claude/Codex/Cursor sessions.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        target_agent: {
          type: "string",
          description: "Optional kind of agent expected to claim it (claude, codex, cursor, ...)",
        },
        priority: { type: "string", enum: ["low", "normal", "high", "urgent"] },
      },
      required: ["title"],
    },
    scope: "agent-tasks.write",
    method: "POST",
    build: (args) => ({ path: "/api/agent-tasks", body: args }),
  },
  {
    name: "list_agent_tasks",
    description:
      "List tasks on the shared agent board. Filter by status (open|claimed|done|cancelled) and/or target_agent.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["open", "claimed", "done", "cancelled"] },
        target_agent: { type: "string" },
      },
    },
    scope: "agent-tasks.read",
    method: "GET",
    build: (args) => ({
      path: "/api/agent-tasks",
      query: {
        status: args.status as string | undefined,
        target_agent: args.target_agent as string | undefined,
      },
    }),
  },
  {
    name: "claim_agent_task",
    description: "Mark an open task as claimed by the current agent.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        agent_name: { type: "string", description: "Identifier of the claiming agent" },
      },
      required: ["id"],
    },
    scope: "agent-tasks.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/agent-tasks/${id}/claim`, body: rest };
    },
  },
  {
    name: "append_agent_task_note",
    description:
      "Append a progress note to an agent task. Notes are chronological and visible to every agent.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        note: { type: "string" },
        agent_name: { type: "string" },
      },
      required: ["id", "note"],
    },
    scope: "agent-tasks.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/agent-tasks/${id}/notes`, body: rest };
    },
  },
  {
    name: "complete_agent_task",
    description:
      "Mark an agent task as done and attach the structured result. Other agents can read it from the task board.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        result: { type: "object", description: "Arbitrary JSON payload with the task's output" },
        agent_name: { type: "string" },
      },
      required: ["id"],
    },
    scope: "agent-tasks.write",
    method: "POST",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/agent-tasks/${id}/complete`, body: rest };
    },
  },
  {
    name: "update_agent_task",
    description: "Update a task on the shared agent board — retitle it, change its priority, or move its status.",
    inputSchema: {
      type: "object",
      properties: {
        id: idArg,
        title: { type: "string" },
        description: { type: "string" },
        priority: { type: "string" },
        status: { type: "string", description: "e.g. open, claimed, done" },
      },
      required: ["id"],
    },
    scope: "agent-tasks.write",
    method: "PATCH",
    build: (args) => {
      const { id, ...rest } = args;
      return { path: `/api/agent-tasks/${id}`, body: compact(rest) };
    },
  },
  {
    name: "delete_agent_task",
    description: "Delete a task from the shared agent board. " + DELETE_WARNING,
    inputSchema: { type: "object", properties: { id: idArg }, required: ["id"] },
    scope: "agent-tasks.write",
    method: "DELETE",
    build: (args) => ({ path: `/api/agent-tasks/${args.id}` }),
  },
];

export function findTool(name: string): McpToolDef | undefined {
  return MCP_TOOLS.find((t) => t.name === name);
}

/**
 * A short fingerprint of the tool catalog: its shape, not just its size.
 *
 * MCP clients cache `tools/list` for the life of a connection, so a client can
 * be operating on a schema the server retired long ago — which looks exactly
 * like "the fix was never deployed". Comparing this value against the one the
 * client is using tells the two cases apart in a single request.
 *
 * Derived from every tool's name, required fields and enums, so any schema
 * change moves it.
 */
export function catalogFingerprint(): string {
  const shape = MCP_TOOLS.map((t) => {
    const props = t.inputSchema.properties as Record<string, { enum?: unknown[] }>;
    // Property *names* matter as much as required/enums: adding a field an
    // agent can now fill in is exactly the kind of change a client must
    // re-fetch to see, and an earlier version of this hash missed it.
    const names = Object.keys(props).sort().join(",");
    const enums = Object.entries(props)
      .filter(([, v]) => Array.isArray(v?.enum))
      .map(([k, v]) => `${k}=${(v.enum as unknown[]).join("|")}`)
      .sort()
      .join(",");
    return `${t.name}:${t.method}:${(t.inputSchema.required ?? []).join("+")}:${names}:${enums}`;
  }).join(";");

  // FNV-1a — short, stable, and no crypto import needed at the edge.
  let hash = 0x811c9dc5;
  for (let i = 0; i < shape.length; i++) {
    hash ^= shape.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function toolsForScopes(
  scopes: string[] | undefined | null,
  allowedTools: string[] | null | undefined
): McpToolDef[] {
  const granted = scopes ?? ["all"];
  const all = granted.includes("all");
  return MCP_TOOLS.filter((tool) => {
    if (allowedTools && allowedTools.length > 0 && !allowedTools.includes(tool.name)) {
      return false;
    }
    if (all) return true;
    if (granted.includes(tool.scope)) return true;
    if (tool.scope.endsWith(".read")) {
      const writeForm = tool.scope.replace(/\.read$/, ".write");
      if (granted.includes(writeForm)) return true;
    }
    return false;
  });
}
