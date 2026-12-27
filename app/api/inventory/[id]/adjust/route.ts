import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

// Manual stock adjustment — records an inventory movement and updates on_hand_qty
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "inventory.write");
  if (guard) return guard;
  const { id: itemId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { type, qty, notes, unit_cost } = body;
  // type: 'in' | 'out' | 'adjust'

  if (!type || qty === undefined) {
    return NextResponse.json({ error: "type and qty are required" }, { status: 400 });
  }

  const { data: item } = await supabase
    .from("inventory_items")
    .select("name, sku, on_hand_qty, reserved_qty, reorder_point")
    .eq("id", itemId)
    .eq("user_id", user.id)
    .single();

  if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404 });

  const qtyBefore = Number(item.on_hand_qty);
  let qtyAfter: number;

  if (type === "adjust") {
    qtyAfter = Number(qty);
  } else if (type === "in") {
    qtyAfter = qtyBefore + Number(qty);
  } else {
    // out
    qtyAfter = qtyBefore - Number(qty);
    if (qtyAfter < 0) {
      return NextResponse.json({ error: "Insufficient stock" }, { status: 400 });
    }
  }

  // Record movement
  const { error: movErr } = await supabase.from("inventory_movements").insert({
    user_id: user.id,
    item_id: itemId,
    type,
    qty: Number(qty),
    qty_before: qtyBefore,
    qty_after: qtyAfter,
    unit_cost: unit_cost ?? null,
    source_type: "manual",
    notes: notes ?? null,
  });

  if (movErr) return NextResponse.json({ error: movErr.message }, { status: 500 });

  // Update on_hand_qty
  const { data: updated, error: upErr } = await supabase
    .from("inventory_items")
    .update({ on_hand_qty: qtyAfter })
    .eq("id", itemId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  // Low-stock alert (respects automation_settings.stock_alert — default ON).
  // Fires when an "out" or "adjust" movement drops on_hand at or below reorder point
  // and the previous level was above the reorder point (so we don't notify every
  // time someone touches an already-low item).
  const reorderPoint = Number(item.reorder_point ?? 0);
  const crossedThreshold =
    reorderPoint > 0 && qtyAfter <= reorderPoint && qtyBefore > reorderPoint;
  if (crossedThreshold) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("automation_settings")
      .eq("id", user.id)
      .maybeSingle();
    const autoAlert =
      (profile?.automation_settings as Record<string, unknown> | null | undefined)
        ?.stock_alert !== false;
    if (autoAlert) {
      const admin = getAdminClient();
      await admin.from("user_notifications").insert({
        user_id: user.id,
        title: `Low stock: ${item.name}`,
        body: `${item.sku ?? ""} is at ${qtyAfter} (reorder point ${reorderPoint}). Time to restock.`,
        type: "inventory",
        link: `/dashboard/inventory/${itemId}`,
      });
    }
  }

  return NextResponse.json(updated);
}
