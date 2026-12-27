import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import { totalOutstanding } from "@/lib/accounting/payments";

export async function GET(req: NextRequest) {
  const guard = await requireScope(req, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const [
    { data: inbound },
    { data: outbound },
    { data: openSalesOrders },
    { data: pendingPOs },
  ] = await Promise.all([
    supabase
      .from("payment_records")
      .select("amount")
      .eq("user_id", user.id)
      .eq("direction", "inbound"),
    supabase
      .from("payment_records")
      .select("amount")
      .eq("user_id", user.id)
      .eq("direction", "outbound"),
    supabase
      .from("sales_orders")
      .select("total, freight_charges, amount_paid")
      .eq("user_id", user.id)
      .in("status", ["confirmed", "processing", "shipped"]),
    supabase
      .from("purchase_orders")
      .select("total, freight_charges, amount_paid")
      .eq("user_id", user.id)
      .in("status", ["sent", "confirmed", "partially_received"]),
  ]);

  const toNum = (arr: Record<string, unknown>[] | null, field: string) =>
    (arr ?? []).reduce((s: number, r: Record<string, unknown>) => s + Number(r[field] ?? 0), 0);

  const totalInbound = toNum(inbound as Record<string, unknown>[], "amount");
  const totalOutbound = toNum(outbound as Record<string, unknown>[], "amount");
  const totalReceivable = totalOutstanding(openSalesOrders);
  const totalPayable = totalOutstanding(pendingPOs);

  return NextResponse.json({
    total_inbound: totalInbound,
    total_outbound: totalOutbound,
    net_cash: totalInbound - totalOutbound,
    accounts_receivable: totalReceivable,
    accounts_payable: totalPayable,
  });
}
