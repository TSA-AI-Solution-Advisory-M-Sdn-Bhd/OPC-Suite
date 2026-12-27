/**
 * Recalculate a purchase order's money columns from its line items.
 *
 * `purchase_order_items.total` is a generated column defined as
 * `qty * unit_price` — it predates the per-line `discount_pct` and `tax_rate`
 * columns added in migration 010 and does not account for either. Summing it
 * therefore dropped every line discount on the floor and left the PO's `tax`
 * column permanently 0.
 *
 * We compute from the raw columns instead:
 *   net  = qty * unit_price * (1 - discount_pct/100)
 *   tax  = net * tax_rate/100
 *
 * `freight_charges` is intentionally not folded in here — it is a header-level
 * charge the UI presents separately, and rolling it into `total` would change
 * figures on existing orders.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

interface PoLine {
  qty: number | null;
  unit_price: number | null;
  discount_pct: number | null;
  tax_rate: number | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function recalcPurchaseOrderTotals(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  poId: string,
  userId: string
): Promise<{ subtotal: number; tax: number; total: number }> {
  const { data: items } = await supabase
    .from("purchase_order_items")
    .select("qty, unit_price, discount_pct, tax_rate")
    .eq("purchase_order_id", poId)
    .eq("user_id", userId);

  let subtotal = 0;
  let tax = 0;

  for (const raw of (items ?? []) as PoLine[]) {
    const net =
      Number(raw.qty ?? 0) *
      Number(raw.unit_price ?? 0) *
      (1 - Number(raw.discount_pct ?? 0) / 100);
    subtotal += net;
    tax += net * (Number(raw.tax_rate ?? 0) / 100);
  }

  subtotal = round2(subtotal);
  tax = round2(tax);
  const total = round2(subtotal + tax);

  await supabase
    .from("purchase_orders")
    .update({ subtotal, tax, total, updated_at: new Date().toISOString() })
    .eq("id", poId)
    .eq("user_id", userId);

  return { subtotal, tax, total };
}
