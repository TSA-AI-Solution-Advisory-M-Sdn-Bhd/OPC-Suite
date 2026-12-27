import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "inventory.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("stock_counts")
    .select("*, stock_count_items(*, inventory_items(name, sku, uom))")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}

// Update counted_qty for a stock count item
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "inventory.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { action, item_updates, notes } = body;

  if (action === "update_items" && item_updates) {
    for (const upd of item_updates as { sci_id: string; counted_qty: number }[]) {
      await supabase
        .from("stock_count_items")
        .update({ counted_qty: upd.counted_qty })
        .eq("id", upd.sci_id)
        .eq("user_id", user.id);
    }
    return NextResponse.json({ success: true });
  }

  if (action === "complete") {
    // Apply variances to inventory
    const { data: sc } = await supabase
      .from("stock_counts")
      .select("*, stock_count_items(*, inventory_items(id, on_hand_qty, name))")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!sc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    for (const sci of (sc.stock_count_items ?? []) as {
      item_id: string; counted_qty: number | null; expected_qty: number;
      inventory_items: { id: string; on_hand_qty: number; name: string };
    }[]) {
      if (sci.counted_qty == null) continue;
      const variance = Number(sci.counted_qty) - Number(sci.expected_qty);
      if (Math.abs(variance) < 0.001) continue;

      const qtyBefore = Number(sci.inventory_items.on_hand_qty);
      const qtyAfter = Number(sci.counted_qty);

      await supabase
        .from("inventory_items")
        .update({ on_hand_qty: qtyAfter })
        .eq("id", sci.item_id)
        .eq("user_id", user.id);

      await supabase.from("inventory_movements").insert({
        user_id: user.id,
        item_id: sci.item_id,
        type: "adjust",
        qty: Math.abs(variance),
        qty_before: qtyBefore,
        qty_after: qtyAfter,
        source_type: "adjustment",
        source_id: id,
        notes: `Stock count adjustment`,
      });
    }

    await supabase
      .from("stock_counts")
      .update({ status: "completed", notes: notes || sc.notes })
      .eq("id", id)
      .eq("user_id", user.id);

    return NextResponse.json({ success: true });
  }

  // General update (status, notes)
  const { data, error } = await supabase
    .from("stock_counts")
    .update({ ...body })
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
