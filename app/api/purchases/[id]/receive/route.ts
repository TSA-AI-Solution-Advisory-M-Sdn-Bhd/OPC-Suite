import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

// GRN — Goods Receipt Note
// POST { lines: [{ item_id, qty_received, inventory_item_id? }] }
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { lines } = body as { lines: { item_id: string; qty_received: number; inventory_item_id?: string }[] };

  if (!lines || !Array.isArray(lines) || lines.length === 0) {
    return NextResponse.json({ error: "lines array required" }, { status: 400 });
  }

  // Verify PO belongs to user
  const { data: po } = await supabase
    .from("purchase_orders")
    .select("id, status, currency")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!po) return NextResponse.json({ error: "PO not found" }, { status: 404 });
  if (po.status === "cancelled") return NextResponse.json({ error: "Cannot receive cancelled PO" }, { status: 400 });

  const errors: string[] = [];

  for (const line of lines) {
    if (!line.item_id || !line.qty_received || line.qty_received <= 0) continue;

    // Update received_qty on PO item
    const { data: poItem } = await supabase
      .from("purchase_order_items")
      .select("id, qty, received_qty, unit_price, inventory_items(id, name, on_hand_qty, cost_price)")
      .eq("id", line.item_id)
      .eq("user_id", user.id)
      .single();

    if (!poItem) { errors.push(`Item ${line.item_id} not found`); continue; }

    const newReceived = Number(poItem.received_qty ?? 0) + line.qty_received;

    await supabase
      .from("purchase_order_items")
      .update({ received_qty: newReceived })
      .eq("id", line.item_id)
      .eq("user_id", user.id);

    // Update inventory if inventory_item_id provided or linked
    const invItemId = line.inventory_item_id ?? (poItem.inventory_items as { id: string } | null)?.id;
    if (invItemId) {
      const { data: invItem } = await supabase
        .from("inventory_items")
        .select("id, on_hand_qty, cost_price, average_cost")
        .eq("id", invItemId)
        .eq("user_id", user.id)
        .single();

      if (invItem) {
        const qtyBefore = Number(invItem.on_hand_qty);
        const qtyAfter = qtyBefore + line.qty_received;
        const poUnitPrice = Number(poItem.unit_price);

        // Weighted Average Cost calculation
        const oldAvgCost = Number(invItem.average_cost) || 0;
        const oldTotalCost = oldAvgCost * qtyBefore;
        const newTotalCost = oldTotalCost + (line.qty_received * poUnitPrice);
        const newAvgCost = qtyAfter > 0 ? Math.round((newTotalCost / qtyAfter) * 100) / 100 : poUnitPrice;

        await supabase
          .from("inventory_items")
          .update({
            on_hand_qty: qtyAfter,
            cost_price: poUnitPrice,
            average_cost: newAvgCost,
          })
          .eq("id", invItemId)
          .eq("user_id", user.id);

        await supabase.from("inventory_movements").insert({
          user_id: user.id,
          item_id: invItemId,
          type: "in",
          qty: line.qty_received,
          qty_before: qtyBefore,
          qty_after: qtyAfter,
          unit_cost: poUnitPrice,
          source_type: "purchase_order",
          source_id: id,
          notes: `GRN from PO`,
        });
      }
    }
  }

  // Determine new PO status
  const { data: allItems } = await supabase
    .from("purchase_order_items")
    .select("qty, received_qty")
    .eq("purchase_order_id", id)
    .eq("user_id", user.id);

  let newStatus = "partially_received";
  if (allItems && allItems.length > 0) {
    const allReceived = allItems.every(
      (i: { qty: number | null; received_qty: number | null }) =>
        Number(i.received_qty ?? 0) >= Number(i.qty ?? 0)
    );
    if (allReceived) newStatus = "received";
  }

  await supabase
    .from("purchase_orders")
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  const { data: updated } = await supabase
    .from("purchase_orders")
    .select("*, suppliers(name), purchase_order_items(*, inventory_items(name, sku, uom))")
    .eq("id", id)
    .single();

  return NextResponse.json({ po: updated, errors: errors.length > 0 ? errors : undefined });
}
