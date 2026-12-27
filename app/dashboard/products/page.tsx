import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ProductEnterpriseView } from "@/modules/products/views/ProductEnterpriseView";
import { requireModule } from "@/lib/moduleGuard";

export default async function ProductsPage() {
  await requireModule("products");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: products }, { data: inventoryItems }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, description, sku, price, currency, category, tags, is_active, created_at")
      .eq("user_id", user.id)
      .order("name"),
    supabase
      .from("inventory_items")
      .select("id, product_id, on_hand_qty, reserved_qty, reorder_point")
      .eq("user_id", user.id)
      .not("product_id", "is", null),
  ]);

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Products</h1>
          <p className="mt-1 text-sm text-slate-500">
            Product catalog — {products?.filter((p) => p.is_active).length ?? 0} active, {products?.length ?? 0} total
          </p>
        </div>
      </div>

      <ProductEnterpriseView
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        initialProducts={(products ?? []) as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        inventoryItems={(inventoryItems ?? []) as any}
      />
    </div>
  );
}
