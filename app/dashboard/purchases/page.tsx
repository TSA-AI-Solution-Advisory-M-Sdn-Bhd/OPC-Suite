import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PurchaseOrderListView } from "@/modules/purchases/views/PurchaseOrderListView";
import { ShoppingCart, Clock, CheckCircle, DollarSign } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/moduleGuard";

export default async function PurchasesPage() {
  await requireModule("purchases");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: orders }, { data: suppliers }] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("*, suppliers(name, code), service_jobs(id, title), projects(id, project_number, title)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("suppliers")
      .select("id, name, code")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name"),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allOrders = (orders ?? []) as any[];
  const pending = allOrders.filter((o) => ["draft", "sent", "confirmed"].includes(o.status));
  const received = allOrders.filter((o) => o.status === "received").length;
  const pendingValue = pending.reduce((s: number, o) => s + Number(o.total), 0);

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Purchases</h1>
          <p className="mt-1 text-sm text-slate-500">Purchase orders and supplier management</p>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-blue-50">
              <ShoppingCart className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{allOrders.length}</div>
              <div className="text-xs text-slate-500">Total POs</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-yellow-50">
              <Clock className="h-5 w-5 text-yellow-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{pending.length}</div>
              <div className="text-xs text-slate-500">Pending</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-green-50">
              <CheckCircle className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{received}</div>
              <div className="text-xs text-slate-500">Received</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-orange-50">
              <DollarSign className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900">{pendingValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
              <div className="text-xs text-slate-500">Pending Value</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <PurchaseOrderListView initialOrders={allOrders as any} suppliers={(suppliers ?? []) as any} />
    </div>
  );
}
