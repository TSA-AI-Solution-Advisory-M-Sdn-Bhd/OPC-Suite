import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const guard = await requireScope(req, "inventory.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("stock_counts")
    .select("*, stock_count_items(id)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "inventory.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { count_number, count_date, notes } = body;

  // Auto-populate items with current stock levels
  const { data: items } = await supabase
    .from("inventory_items")
    .select("id, on_hand_qty")
    .eq("user_id", user.id)
    .eq("is_active", true);

  const { data: sc, error } = await supabase
    .from("stock_counts")
    .insert({ user_id: user.id, count_number, count_date: count_date ?? new Date().toISOString().split("T")[0], notes } as never)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (items && items.length > 0) {
    await supabase.from("stock_count_items").insert(
      items.map((i: { id: string; on_hand_qty: number | null }) => ({
        stock_count_id: (sc as { id: string }).id,
        user_id: user.id,
        item_id: i.id,
        expected_qty: i.on_hand_qty ?? 0,
        counted_qty: null,
      })) as never
    );
  }

  return NextResponse.json(sc, { status: 201 });
}
