import { NextRequest, NextResponse } from "next/server";
import { recalcPurchaseOrderTotals } from "@/lib/purchases/totals";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("purchase_order_items")
    .select("*, inventory_items(name, sku, uom, on_hand_qty)")
    .eq("purchase_order_id", id)
    .eq("user_id", user.id)
    .order("created_at");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { description, qty, unit_price, discount_pct, tax_rate } = body;
  // `inventory_item_id` is a common alias for the column, which is `item_id`.
  // It used to be dropped silently, leaving the line unlinked from stock so
  // receiving the PO could not raise inventory for it.
  const item_id = body.item_id ?? body.inventory_item_id;

  if (!description || qty == null || unit_price == null) {
    return NextResponse.json({ error: "description, qty, unit_price required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("purchase_order_items")
    .insert({
      purchase_order_id: id,
      user_id: user.id,
      description,
      qty: Number(qty),
      unit_price: Number(unit_price),
      discount_pct: discount_pct == null ? 0 : Number(discount_pct),
      tax_rate: tax_rate == null ? 0 : Number(tax_rate),
      item_id: item_id || null,
    })
    .select("*, inventory_items(name, sku, uom)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await recalcPurchaseOrderTotals(supabase, id, user.id);
  return NextResponse.json(data, { status: 201 });
}

