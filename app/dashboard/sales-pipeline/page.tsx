import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SalesPipelineKanbanView } from "@/modules/sales-orders/views/SalesPipelineKanbanView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Sales Pipeline — OPC Suite" };

export default async function SalesPipelinePage() {
  await requireModule("sales_pipeline");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: stages }, { data: orders }] = await Promise.all([
    supabase
      .from("pipeline_stages")
      .select("id, name, color, order_index")
      .eq("user_id", user.id)
      .eq("type", "sales_order")
      .order("order_index"),
    supabase
      .from("sales_orders")
      .select("id, so_number, status, stage_id, total, currency, delivery_date, priority, contacts(name)")
      .eq("user_id", user.id)
      .neq("status", "cancelled")
      .order("order_date", { ascending: false }),
  ]);

  return (
    <div className="space-y-5">
      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Sales Pipeline</h1>
        <p className="mt-1 text-sm text-slate-500">
          Drag and drop orders between stages. Configure stages in{" "}
          <a href="/dashboard/settings/pipeline" className="text-indigo-600 hover:underline">Settings → Pipeline</a>.
        </p>
      </div>

      <SalesPipelineKanbanView
        stages={stages ?? []}
        initialOrders={(orders ?? []) as Parameters<typeof SalesPipelineKanbanView>[0]["initialOrders"]}
      />
    </div>
  );
}
