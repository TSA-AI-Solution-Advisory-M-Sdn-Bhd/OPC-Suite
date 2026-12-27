import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AccountingEnterpriseView } from "@/modules/accounting/views/AccountingEnterpriseView";
import { requireModule } from "@/lib/moduleGuard";
import { totalOutstanding } from "@/lib/accounting/payments";

export default async function AccountingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireModule("accounting");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [
    { data: inbound },
    { data: outbound },
    { data: openSalesOrders },
    { data: pendingPOs },
    { data: recentPayments },
  ] = await Promise.all([
    supabase.from("payment_records").select("amount").eq("user_id", user.id).eq("direction", "inbound"),
    supabase.from("payment_records").select("amount").eq("user_id", user.id).eq("direction", "outbound"),
    supabase.from("sales_orders").select("total, freight_charges, amount_paid").eq("user_id", user.id).in("status", ["confirmed", "processing", "shipped"]),
    supabase.from("purchase_orders").select("total, freight_charges, amount_paid").eq("user_id", user.id).in("status", ["sent", "confirmed", "partially_received"]),
    supabase.from("payment_records").select("*").eq("user_id", user.id).order("paid_at", { ascending: false }).limit(30),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toNum = (arr: any[] | null, field: string) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (arr ?? []).reduce((s: number, r: any) => s + Number(r[field] ?? 0), 0);

  const totalInbound = toNum(inbound as never, "amount");
  const totalOutbound = toNum(outbound as never, "amount");

  const summary = {
    total_inbound: totalInbound,
    total_outbound: totalOutbound,
    net_cash: totalInbound - totalOutbound,
    accounts_receivable: totalOutstanding(openSalesOrders),
    accounts_payable: totalOutstanding(pendingPOs),
  };

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Accounting</h1>
          <p className="mt-1 text-sm text-slate-500">P&L, AR/AP aging, chart of accounts, and journal entries</p>
        </div>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <AccountingEnterpriseView summary={summary} recentPayments={(recentPayments ?? []) as any} initialTab={(await searchParams).tab} />
    </div>
  );
}
