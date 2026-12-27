import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "sales.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("sales_order_items")
    .select("*, products(name, sku), inventory_items(name, sku, uom, on_hand_qty)")
    .eq("sales_order_id", id)
    .eq("user_id", user.id)
    .order("created_at");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "sales.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { description, qty, unit_price, discount_pct, product_id, item_id } = body;

  if (!description || qty == null || unit_price == null) {
    return NextResponse.json({ error: "description, qty, unit_price required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("sales_order_items")
    .insert({
      sales_order_id: id,
      user_id: user.id,
      description,
      qty: Number(qty),
      unit_price: Number(unit_price),
      discount_pct: Number(discount_pct ?? 0),
      product_id: product_id || null,
      item_id: item_id || null,
    })
    .select("*, products(name, sku)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Recalculate SO totals
  await recalcSOTotals(supabase, id, user.id);

  return NextResponse.json(data, { status: 201 });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function recalcSOTotals(supabase: any, soId: string, userId: string) {
  const { data: items } = await supabase
    .from("sales_order_items")
    .select("total")
    .eq("sales_order_id", soId)
    .eq("user_id", userId);

  const subtotal = (items ?? []).reduce((s: number, i: { total: number }) => s + Number(i.total), 0);
  const tax = subtotal * 0; // tax calculated separately via tax compliance module

  await supabase
    .from("sales_orders")
    .update({ subtotal, total: subtotal + tax, updated_at: new Date().toISOString() })
    .eq("id", soId)
    .eq("user_id", userId);
}
