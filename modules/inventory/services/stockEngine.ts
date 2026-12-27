import { getAdminClient } from "@/lib/supabase/admin";

interface StockItem {
  item_id: string;
  qty: number;
  unit_cost?: number;
}

export type StockOperation = "reserve" | "deduct" | "release";

/**
 * Reserve stock for an SO (locks qty without reducing on_hand_qty)
 * Called when SO moves to 'confirmed'
 */
export async function reserveStock(
  userId: string,
  sourceId: string, // sales_order id
  items: StockItem[]
): Promise<{ ok: boolean; error?: string }> {
  const db = getAdminClient();

  for (const item of items) {
    if (!item.item_id) continue;

    const { data, error } = await db
      .from("inventory_items")
      .select("on_hand_qty, reserved_qty")
      .eq("id", item.item_id)
      .eq("user_id", userId)
      .single();

    if (error || !data) return { ok: false, error: `Item ${item.item_id} not found` };

    const available = Number(data.on_hand_qty) - Number(data.reserved_qty);
    if (available < item.qty) {
      return { ok: false, error: `Insufficient available stock for item ${item.item_id}` };
    }

    await db
      .from("inventory_items")
      .update({ reserved_qty: Number(data.reserved_qty) + item.qty })
      .eq("id", item.item_id);
  }

  return { ok: true };
}

/**
 * Deduct stock and release reservation (on SO delivered/shipped)
 * Records movement ledger entries
 */
export async function deductStock(
  userId: string,
  sourceId: string, // sales_order id
  items: StockItem[]
): Promise<{ ok: boolean; error?: string }> {
  const db = getAdminClient();

  for (const item of items) {
    if (!item.item_id) continue;

    const { data, error } = await db
      .from("inventory_items")
      .select("on_hand_qty, reserved_qty, average_cost")
      .eq("id", item.item_id)
      .eq("user_id", userId)
      .single();

    if (error || !data) return { ok: false, error: `Item ${item.item_id} not found` };

    const qtyBefore = Number(data.on_hand_qty);
    const qtyAfter = qtyBefore - item.qty;

    if (qtyAfter < 0) {
      return { ok: false, error: `Stock would go negative for item ${item.item_id}` };
    }

    const costUsed = item.unit_cost ?? (Number(data.average_cost) || null);

    await db.from("inventory_movements").insert({
      user_id: userId,
      item_id: item.item_id,
      type: "out",
      qty: item.qty,
      qty_before: qtyBefore,
      qty_after: qtyAfter,
      unit_cost: costUsed,
      source_type: "sales_order",
      source_id: sourceId,
      notes: `Auto-deducted on SO delivery`,
    });

    // Update on_hand_qty and release reservation
    await db
      .from("inventory_items")
      .update({
        on_hand_qty: qtyAfter,
        reserved_qty: Math.max(0, Number(data.reserved_qty) - item.qty),
      })
      .eq("id", item.item_id);
  }

  return { ok: true };
}

/**
 * Release reservation without deducting (on SO cancelled)
 */
export async function releaseStock(
  userId: string,
  items: StockItem[]
): Promise<{ ok: boolean; error?: string }> {
  const db = getAdminClient();

  for (const item of items) {
    if (!item.item_id) continue;

    const { data } = await db
      .from("inventory_items")
      .select("reserved_qty")
      .eq("id", item.item_id)
      .eq("user_id", userId)
      .single();

    if (!data) continue;

    await db
      .from("inventory_items")
      .update({ reserved_qty: Math.max(0, Number(data.reserved_qty) - item.qty) })
      .eq("id", item.item_id);
  }

  return { ok: true };
}
