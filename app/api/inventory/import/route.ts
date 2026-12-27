import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(req: NextRequest) {
  const guard = await requireScope(req, "inventory.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const rows = (body.rows ?? []) as Record<string, string>[];
  if (!rows.length) return NextResponse.json({ error: "No rows" }, { status: 400 });

  const records = rows.map((r) => ({
    user_id: user.id,
    name: r.name ?? r.Name ?? "",
    sku: r.sku ?? r.SKU ?? null,
    uom: r.uom ?? r.UOM ?? "unit",
    on_hand_qty: Number(r.on_hand ?? r["On Hand"] ?? 0),
    reserved_qty: 0,
    reorder_point: Number(r.reorder_point ?? r["Reorder Point"] ?? 0),
    cost_price: r.cost_price ?? r["Cost Price"] ? Number(r.cost_price ?? r["Cost Price"]) : null,
    currency: r.currency ?? r.Currency ?? "USD",
    category: r.category ?? r.Category ?? null,
    barcode: r.barcode ?? r.Barcode ?? null,
    is_active: true,
  })).filter((r) => r.name);

  const { data, error } = await supabase.from("inventory_items").insert(records).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ count: data?.length ?? 0 });
}
