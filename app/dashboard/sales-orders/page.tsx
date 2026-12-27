import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { SalesOrderListView } from "@/modules/sales-orders/views/SalesOrderListView";
import { FileText, Clock, CheckCircle, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/moduleGuard";

export default async function SalesOrdersPage() {
  await requireModule("sales_orders");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: orders }, { data: contacts }] = await Promise.all([
    supabase
      .from("sales_orders")
      .select("*, contacts(name, email, phone)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("contacts")
      .select("id, name, email")
      .eq("user_id", user.id)
      .order("name")
      .limit(200),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allOrders = (orders ?? []) as any[];
  const openOrders = allOrders.filter((o) => ["confirmed", "processing", "shipped"].includes(o.status));
  const deliveredCount = allOrders.filter((o) => o.status === "delivered").length;
  const openValue = openOrders.reduce((s: number, o) => s + Number(o.total), 0);

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Sales Orders</h1>
          <p className="mt-1 text-sm text-slate-500">Customer orders and fulfilment tracking</p>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-indigo-50">
              <FileText className="h-5 w-5 text-indigo-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{allOrders.length}</div>
              <div className="text-xs text-slate-500">Total Orders</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-blue-50">
              <Clock className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{openOrders.length}</div>
              <div className="text-xs text-slate-500">Open / Active</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-green-50">
              <CheckCircle className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900">{deliveredCount}</div>
              <div className="text-xs text-slate-500">Delivered</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 rounded-2xl">
          <CardContent className="p-4 flex gap-3 items-center">
            <div className="p-2 rounded-lg bg-purple-50">
              <TrendingUp className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900">
                {openValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="text-xs text-slate-500">Open Value</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <SalesOrderListView initialOrders={allOrders as any} contacts={(contacts ?? []) as any} />
    </div>
  );
}
