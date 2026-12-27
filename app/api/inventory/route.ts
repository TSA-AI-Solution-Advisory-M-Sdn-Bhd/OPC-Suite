import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "inventory.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const lowStock = searchParams.get("low_stock") === "true";

  let query = supabase
    .from("inventory_items")
    .select("*, products(name, sku)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (q) {
    query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%`);
  }
  if (lowStock) {
    query = query.gt("reorder_point", 0);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const result = lowStock
    ? data?.filter((i) => (i.on_hand_qty ?? 0) <= (i.reorder_point ?? 0))
    : data;
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "inventory.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { data, error } = await supabase
    .from("inventory_items")
    .insert({ ...body, user_id: user.id } as never)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
