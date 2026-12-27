import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import { totalOutstanding } from "@/lib/accounting/payments";

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const asOf = searchParams.get("as_of") ?? new Date().toISOString().slice(0, 10);
  const filterProjectId = searchParams.get("project_id");
  const filterServiceJobId = searchParams.get("service_job_id");

  let inboundQ = supabase
    .from("payment_records")
    .select("amount")
    .eq("user_id", user.id)
    .eq("direction", "inbound")
    .lte("paid_at", asOf);
  let outboundQ = supabase
    .from("payment_records")
    .select("amount")
    .eq("user_id", user.id)
    .eq("direction", "outbound")
    .lte("paid_at", asOf);

  if (filterProjectId) {
    inboundQ = inboundQ.eq("project_id", filterProjectId);
    outboundQ = outboundQ.eq("project_id", filterProjectId);
  }
  if (filterServiceJobId) {
    inboundQ = inboundQ.eq("service_job_id", filterServiceJobId);
    outboundQ = outboundQ.eq("service_job_id", filterServiceJobId);
  }

  const [
    { data: inbound },
    { data: outbound },
    { data: openAR },
    { data: openAP },
    { data: pendingPayroll },
    { data: pendingClaims },
    { data: inventoryItems },
    { data: fixedAssets },
    { data: activeLoans },
  ] = await Promise.all([
    inboundQ,
    outboundQ,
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
    supabase
      .from("payroll_runs")
      .select("payroll_items(net_pay)")
      .eq("user_id", user.id)
      .eq("status", "draft"),
    supabase
      .from("claims")
      .select("amount_approved")
      .eq("user_id", user.id)
      .in("status", ["approved"]),
    supabase
      .from("inventory_items")
      .select("on_hand_qty, cost_price, average_cost")
      .eq("user_id", user.id)
      .gt("on_hand_qty", 0),
    supabase
      .from("fixed_assets")
      .select("purchase_price, accumulated_depreciation, net_book_value")
      .eq("user_id", user.id)
      .eq("status", "active"),
    supabase
      .from("loans")
      .select("outstanding_balance")
      .eq("user_id", user.id)
      .eq("status", "active"),
  ]);

  const sum = (arr: Record<string, unknown>[] | null, field: string) =>
    (arr ?? []).reduce((s, r) => s + Number(r[field] ?? 0), 0);

  const cashBalance = sum(inbound as Record<string, unknown>[], "amount") - sum(outbound as Record<string, unknown>[], "amount");
  const accountsReceivable = totalOutstanding(openAR);

  let inventoryValue = 0;
  for (const item of inventoryItems ?? []) {
    const rec = item as Record<string, unknown>;
    const qty = Number(rec.on_hand_qty ?? 0);
    const cost = Number(rec.average_cost ?? rec.cost_price ?? 0);
    inventoryValue += qty * cost;
  }

  let fixedAssetGross = 0;
  let fixedAssetDepreciation = 0;
  let fixedAssetNBV = 0;
  for (const a of fixedAssets ?? []) {
    const rec = a as Record<string, unknown>;
    fixedAssetGross += Number(rec.purchase_price ?? 0);
    fixedAssetDepreciation += Number(rec.accumulated_depreciation ?? 0);
    fixedAssetNBV += Number(rec.net_book_value ?? 0);
  }

  const totalAssets = cashBalance + accountsReceivable + inventoryValue + fixedAssetNBV;

  const accountsPayable = totalOutstanding(openAP);

  let payrollPayable = 0;
  for (const run of pendingPayroll ?? []) {
    const items = (run as Record<string, unknown>).payroll_items as Array<Record<string, number>> | undefined;
    for (const item of items ?? []) {
      payrollPayable += Number(item.net_pay ?? 0);
    }
  }

  const claimsPayable = sum(pendingClaims as Record<string, unknown>[], "amount_approved");

  const loanBalance = (activeLoans ?? []).reduce(
    (s, r) => s + Number((r as Record<string, unknown>).outstanding_balance ?? 0), 0
  );

  const totalLiabilities = accountsPayable + payrollPayable + claimsPayable + loanBalance;
  const equity = totalAssets - totalLiabilities;

  return NextResponse.json({
    as_of: asOf,
    assets: {
      cash: cashBalance,
      accounts_receivable: accountsReceivable,
      inventory: inventoryValue,
      fixed_assets_gross: fixedAssetGross,
      fixed_assets_depreciation: fixedAssetDepreciation,
      fixed_assets_net: fixedAssetNBV,
      total: totalAssets,
    },
    liabilities: {
      accounts_payable: accountsPayable,
      payroll_payable: payrollPayable,
      claims_payable: claimsPayable,
      loans_outstanding: loanBalance,
      total: totalLiabilities,
    },
    equity: {
      retained_earnings: equity,
      total: equity,
    },
    total_liabilities_and_equity: totalLiabilities + equity,
  });
}
