import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { SuppliersView } from "@/modules/suppliers/views/SuppliersView";
import { Building2, ShoppingCart, TrendingDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/moduleGuard";

export default async function SuppliersPage() {
  await requireModule("suppliers");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: suppliers }, { data: openPOs }, { data: products }] = await Promise.all([
    supabase.from("suppliers").select("*").eq("user_id", user.id).order("name"),
    supabase.from("purchase_orders").select("total").eq("user_id", user.id)
      .in("status", ["sent", "confirmed", "partially_received"]),
    supabase.from("products").select("id, name, sku").eq("user_id", user.id).eq("is_active", true).order("name"),
  ]);

  const allSuppliers = suppliers ?? [];
  const activeSuppliers = allSuppliers.filter((s) => s.is_active).length;
  const openPOValue = (openPOs ?? []).reduce((s, p) => s + Number(p.total), 0);

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Suppliers</h1>
          <p className="mt-1 text-sm text-slate-500">Vendor management, contact info, and payment terms</p>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-emerald-50">
              <Building2 className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{activeSuppliers}</div>
              <div className="text-xs text-slate-500">Active Suppliers</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-blue-50">
              <ShoppingCart className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{allSuppliers.length}</div>
              <div className="text-xs text-slate-500">Total Suppliers</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-orange-50">
              <TrendingDown className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900">
                {openPOValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="text-xs text-slate-500">Open PO Value</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <SuppliersView initialSuppliers={allSuppliers as any} products={products ?? []} />
    </div>
  );
}
