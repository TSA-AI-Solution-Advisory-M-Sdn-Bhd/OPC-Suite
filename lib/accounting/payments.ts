import type { SupabaseClient } from "@supabase/supabase-js";

/** Payment methods `payment_records.method` accepts. */
export const PAYMENT_METHODS = ["cash", "bank_transfer", "card", "cheque", "ewallet", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/**
 * Map a method name from another form or an API caller to one the payments
 * table accepts. Unknown names become "other" so the payment is still saved.
 */
export function toPaymentMethod(raw: unknown, fallback: PaymentMethod): PaymentMethod {
  const value = String(raw ?? "").trim().toLowerCase();
  if (!value) return fallback;
  if (value === "credit_card" || value === "debit_card") return "card";
  return PAYMENT_METHODS.find((m) => m === value) ?? "other";
}

interface OrderMoney {
  total: number | string | null;
  freight_charges?: number | string | null;
  amount_paid?: number | string | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the order costs in all. Freight is stored apart from `total`. */
export function orderAmount(order: OrderMoney): number {
  return round2(Number(order.total ?? 0) + Number(order.freight_charges ?? 0));
}

/** What is still to be paid. An overpaid order owes nothing. */
export function orderOutstanding(order: OrderMoney): number {
  return Math.max(0, round2(orderAmount(order) - Number(order.amount_paid ?? 0)));
}

/** Sum of what is still to be paid over a list of orders. */
export function totalOutstanding(orders: OrderMoney[] | null): number {
  return round2((orders ?? []).reduce((sum, order) => sum + orderOutstanding(order), 0));
}

/** The order a payment belongs to, with the fields a new payment takes from it. */
export interface LinkedOrder {
  currency: string | null;
  contact_id?: string | null;
  supplier_id?: string | null;
  project_id?: string | null;
  service_job_id?: string | null;
}

type LinkResult = { ok: true; order: LinkedOrder | null } | { ok: false; error: string; status: 400 | 500 };

/**
 * Check what a payment says it belongs to. Only the caller's own orders are
 * accepted, and only in the order's currency: a balance cannot mix currencies.
 */
export async function checkPaymentLink(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  userId: string,
  payment: { source_type?: unknown; source_id?: unknown; currency?: unknown }
): Promise<LinkResult> {
  const { source_type: type, source_id: id, currency } = payment;
  if (type !== "sales_order" && type !== "purchase_order") return { ok: true, order: null };
  if (!id) return { ok: true, order: null };

  const isSale = type === "sales_order";
  const label = isSale ? "Sales order" : "Purchase order";
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(id))) {
    return { ok: false, error: `${label} not found`, status: 400 };
  }

  const { data, error } = isSale
    ? await supabase
        .from("sales_orders")
        .select("currency, contact_id")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle()
    : await supabase
        .from("purchase_orders")
        .select("currency, supplier_id, project_id, service_job_id")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle();

  if (error) return { ok: false, error: error.message, status: 500 };
  if (!data) return { ok: false, error: `${label} not found`, status: 400 };

  const order = data as LinkedOrder;
  if (currency && order.currency && currency !== order.currency) {
    return {
      ok: false,
      error: `This order is in ${order.currency}. Record the payment in ${order.currency} to link it.`,
      status: 400,
    };
  }
  return { ok: true, order };
}
