/**
 * The sales-order status flow, configured per workspace.
 *
 * The stages were hardcoded as draft → confirmed → processing → shipped →
 * delivered, which describes shipping physical goods. A consulting or services
 * business has nothing to pick, pack or ship, and was forced through two
 * meaningless hops to close an engagement.
 *
 * `automation_settings.sales_order_flow` now holds the ordered list of statuses
 * a workspace actually uses. It defaults to the full chain, so existing
 * workspaces behave exactly as before.
 *
 * What stays fixed is the *vocabulary*, not the path. The statuses remain the
 * ones the `sales_orders.status` CHECK constraint allows, and each keeps its
 * meaning for automation:
 *
 *   confirmed  → reserve stock, raise the order confirmation
 *   shipped    → deduct stock
 *   delivered  → deduct stock (if not already), mark paid, run accounting/tax
 *   cancelled  → release any reserved stock
 *
 * A custom flow must therefore be a *subsequence* of the canonical order —
 * you may drop stages you do not use, but you may not reorder them, because
 * delivering before confirming would deduct stock that was never reserved.
 */
export const SO_STATUSES = [
  "draft",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type SOStatus = (typeof SO_STATUSES)[number];

/** Ordered spine. `cancelled` sits outside it — reachable from anywhere. */
const CANONICAL_ORDER: SOStatus[] = [
  "draft",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
];

export const DEFAULT_SO_FLOW: SOStatus[] = [...CANONICAL_ORDER];

/** A ready-made flow for businesses that do not ship anything. */
export const SERVICE_SO_FLOW: SOStatus[] = ["draft", "confirmed", "delivered"];

export interface FlowValidation {
  ok: boolean;
  flow: SOStatus[];
  error?: string;
}

/**
 * Validates a candidate flow and returns it, or explains why it was rejected.
 *
 * Rules: at least draft plus one more, every entry a real status, no repeats,
 * must start at `draft` and end at `delivered`, and must run in canonical
 * order. `cancelled` is implicit and must not be listed.
 */
export function validateFlow(candidate: unknown): FlowValidation {
  if (!Array.isArray(candidate) || candidate.length === 0) {
    return { ok: false, flow: DEFAULT_SO_FLOW, error: "sales_order_flow must be a non-empty array of statuses" };
  }

  const flow = candidate.map((s) => String(s)) as SOStatus[];

  for (const s of flow) {
    if (!CANONICAL_ORDER.includes(s)) {
      const reason =
        s === "cancelled"
          ? "'cancelled' is always available and must not be listed"
          : `'${s}' is not a sales order status`;
      return { ok: false, flow: DEFAULT_SO_FLOW, error: reason };
    }
  }

  if (new Set(flow).size !== flow.length) {
    return { ok: false, flow: DEFAULT_SO_FLOW, error: "sales_order_flow must not repeat a status" };
  }
  if (flow.length < 2) {
    return { ok: false, flow: DEFAULT_SO_FLOW, error: "sales_order_flow needs at least a start and an end status" };
  }
  if (flow[0] !== "draft") {
    return { ok: false, flow: DEFAULT_SO_FLOW, error: "sales_order_flow must start with 'draft'" };
  }
  if (flow[flow.length - 1] !== "delivered") {
    return {
      ok: false,
      flow: DEFAULT_SO_FLOW,
      error: "sales_order_flow must end with 'delivered' — that is the status that closes an order and settles payment",
    };
  }

  const positions = flow.map((s) => CANONICAL_ORDER.indexOf(s));
  for (let i = 1; i < positions.length; i++) {
    if (positions[i] <= positions[i - 1]) {
      return {
        ok: false,
        flow: DEFAULT_SO_FLOW,
        error:
          "sales_order_flow must follow the order draft → confirmed → processing → shipped → delivered. Stages may be omitted but not reordered, because stock is reserved on 'confirmed' before it is deducted later.",
      };
    }
  }

  return { ok: true, flow };
}

/** Reads the workspace's flow, falling back to the default when unset or invalid. */
export function flowFromSettings(settings: unknown): SOStatus[] {
  const raw = (settings as Record<string, unknown> | null | undefined)?.sales_order_flow;
  if (raw === undefined || raw === null) return DEFAULT_SO_FLOW;
  const result = validateFlow(raw);
  return result.ok ? result.flow : DEFAULT_SO_FLOW;
}

/**
 * Builds the transition graph for a flow: each stage advances to the next one,
 * and anything not yet delivered can be cancelled. Both end states are final.
 */
export function transitionsForFlow(flow: SOStatus[]): Record<SOStatus, SOStatus[]> {
  const graph = Object.fromEntries(SO_STATUSES.map((s) => [s, [] as SOStatus[]])) as Record<
    SOStatus,
    SOStatus[]
  >;

  flow.forEach((status, i) => {
    const next = flow[i + 1];
    if (next) graph[status] = [next, "cancelled"];
  });

  // Statuses the workspace has dropped still need a way forward for orders
  // created before the flow changed: send them to the next stage still in use.
  for (const status of CANONICAL_ORDER) {
    if (flow.includes(status)) continue;
    const pos = CANONICAL_ORDER.indexOf(status);
    const onward = flow.find((s) => CANONICAL_ORDER.indexOf(s) > pos);
    if (onward) graph[status] = [onward, "cancelled"];
  }

  return graph;
}
