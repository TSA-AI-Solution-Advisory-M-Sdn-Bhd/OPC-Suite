import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { InventoryEnterpriseView } from "@/modules/inventory/views/InventoryEnterpriseView";
import { requireModule } from "@/lib/moduleGuard";

export default async function InventoryPage() {
  await requireModule("inventory");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: items }, { data: suppliers }] = await Promise.all([
    supabase
      .from("inventory_items")
      .select("id, name, sku, uom, on_hand_qty, reserved_qty, reorder_point, max_stock_level, cost_price, currency, location, category, barcode, lead_time_days, is_active, supplier_id, suppliers(id, name)")
      .eq("user_id", user.id)
      .order("name"),
    supabase
      .from("suppliers")
      .select("id, name")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Inventory</h1>
          <p className="mt-1 text-sm text-slate-500">Stock levels, movements, and physical counts</p>
        </div>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <InventoryEnterpriseView initialItems={(items ?? []) as any} suppliers={suppliers ?? []} />
    </div>
  );
}
