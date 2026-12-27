import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 * Where a payment belongs in the statement. Purchase orders count as cost of
 * goods when received, and claims from the claims table, so the payments that
 * settle them are left out here: counting both would double the cost.
 */
function paymentLine(p: { direction: string; source_type: string | null; amount: number | string }): {
  line: "revenue" | "other_expenses";
  amount: number;
} | null {
  const amount = Number(p.amount);
  if (p.source_type === "purchase_order" || p.source_type === "claim") return null;
  if (p.direction === "inbound") return { line: "revenue", amount };
  // Money given back on a sales order lowers sales.
  if (p.source_type === "sales_order") return { line: "revenue", amount: -amount };
  return { line: "other_expenses", amount };
}

type SettledClaim = {
  claim_type: string | null;
  amount_approved: number | string | null;
  claim_settlements: { settlement_type: string; amount: number | string }[] | null;
};

/**
 * What a settled claim cost. A supplier claim brings money in, so it is
 * negative. Settling with a replacement, a credit note, a return to stock or a
 * write-off moves no money.
 */
function claimCost(claim: SettledClaim): number {
  const settlements = claim.claim_settlements ?? [];
  const amount = settlements.length
    ? settlements
        .filter((s) => ["refund", "reimbursement"].includes(s.settlement_type))
        .reduce((sum, s) => sum + Number(s.amount), 0)
    : Number(claim.amount_approved ?? 0);
  return claim.claim_type === "supplier" ? -amount : amount;
}

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const filterProjectId = searchParams.get("project_id");
  const filterServiceJobId = searchParams.get("service_job_id");

  // An explicit from/to range wins; otherwise fall back to a whole calendar
  // year. API callers were sending from/to (the MCP tool advertises a date
  // range) and silently getting the current year back instead.
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  for (const [name, value] of [["from", fromParam], ["to", toParam]] as const) {
    if (value !== null && !ISO_DATE.test(value)) {
      return NextResponse.json(
        { error: `${name} must be a date in YYYY-MM-DD format` },
        { status: 400 }
      );
    }
  }

  const year = Number(searchParams.get("year") ?? new Date().getFullYear());
  if (!Number.isFinite(year)) {
    return NextResponse.json({ error: "year must be a number" }, { status: 400 });
  }

  const startDate = fromParam ?? `${year}-01-01`;
  const endDate = toParam ?? `${year}-12-31`;

  if (endDate < startDate) {
    return NextResponse.json(
      { error: "to must be on or after from" },
      { status: 400 }
    );
  }

  // settled_at is a timestamp, so "up to endDate" means before the next day.
  const dayAfterEnd = new Date(`${endDate}T00:00:00Z`);
  dayAfterEnd.setUTCDate(dayAfterEnd.getUTCDate() + 1);

  let paymentsQ = supabase
    .from("payment_records")
    .select("direction, amount, paid_at, source_type")
    .eq("user_id", user.id)
    .gte("paid_at", startDate)
    .lte("paid_at", endDate);
  // Claims paid through payroll are already part of net pay.
  let claimsQ = supabase
    .from("claims")
    .select("claim_type, amount_approved, settled_at, expense_category, project_id, service_job_id, claim_settlements(settlement_type, amount)")
    .eq("user_id", user.id)
    .eq("status", "settled")
    .is("payroll_item_id", null)
    .gte("settled_at", startDate)
    .lt("settled_at", dayAfterEnd.toISOString());
  let posQ = supabase
    .from("purchase_orders")
    .select("total, order_date")
    .eq("user_id", user.id)
    .eq("status", "received")
    .gte("order_date", startDate)
    .lte("order_date", endDate);

  if (filterProjectId) {
    paymentsQ = paymentsQ.eq("project_id", filterProjectId);
    claimsQ = claimsQ.eq("project_id", filterProjectId);
    posQ = posQ.eq("project_id", filterProjectId);
  }
  if (filterServiceJobId) {
    paymentsQ = paymentsQ.eq("service_job_id", filterServiceJobId);
    claimsQ = claimsQ.eq("service_job_id", filterServiceJobId);
    posQ = posQ.eq("service_job_id", filterServiceJobId);
  }

  let deliveredQ = supabase
    .from("sales_orders")
    .select("total, subtotal, order_date")
    .eq("user_id", user.id)
    .eq("status", "delivered")
    .gte("order_date", startDate)
    .lte("order_date", endDate);
  if (filterProjectId) deliveredQ = deliveredQ.eq("project_id", filterProjectId);

  const [
    { data: payments },
    { data: deliveredOrders },
    { data: receivedPOs },
    { data: payrollRuns },
    { data: settledClaims },
    { data: recurringExpenses },
    { data: loanPayments },
    { data: depreciationAssets },
  ] = await Promise.all([
    paymentsQ,
    deliveredQ,
    posQ,
    supabase
      .from("payroll_runs")
      .select("id, period_start, status, payroll_items(net_pay, epf_employer, socso_employer, eis_employer)")
      .eq("user_id", user.id)
      .eq("status", "completed")
      .gte("period_start", startDate)
      .lte("period_start", endDate),
    claimsQ,
    supabase
      .from("recurring_expenses")
      .select("amount, frequency, category, next_due_date, start_date")
      .eq("user_id", user.id)
      .eq("is_active", true),
    supabase
      .from("loan_payments")
      .select("interest_portion, principal_portion, payment_date")
      .eq("user_id", user.id)
      .gte("payment_date", startDate)
      .lte("payment_date", endDate),
    supabase
      .from("fixed_assets")
      .select("accumulated_depreciation, purchase_price, useful_life_months, depreciation_method, residual_value, purchase_date")
      .eq("user_id", user.id)
      .eq("status", "active"),
  ]);

  const paymentLines = (payments ?? []).flatMap((p) => {
    const entry = paymentLine(p);
    return entry ? [{ ...entry, month: p.paid_at?.slice(5, 7), source: p.source_type || "other" }] : [];
  });
  const sumLine = (line: "revenue" | "other_expenses") =>
    paymentLines.reduce((s, p) => (p.line === line ? s + p.amount : s), 0);

  const totalRevenue = sumLine("revenue");
  const cogs = (receivedPOs ?? []).reduce((s, r) => s + Number(r.total), 0);

  let payrollTotal = 0;
  let payrollEmployerContributions = 0;
  for (const run of payrollRuns ?? []) {
    const items = (run as Record<string, unknown>).payroll_items as Array<Record<string, number>> | undefined;
    for (const item of items ?? []) {
      payrollTotal += Number(item.net_pay ?? 0);
      payrollEmployerContributions += Number(item.epf_employer ?? 0) + Number(item.socso_employer ?? 0) + Number(item.eis_employer ?? 0);
    }
  }

  const claimsTotal = (settledClaims ?? []).reduce((s, r) => s + claimCost(r), 0);

  const loanInterestTotal = (loanPayments ?? []).reduce(
    (s, r) => s + Number((r as Record<string, unknown>).interest_portion ?? 0), 0
  );

  let annualDepreciation = 0;
  for (const a of depreciationAssets ?? []) {
    const rec = a as Record<string, unknown>;
    const price = Number(rec.purchase_price ?? 0);
    const residual = Number(rec.residual_value ?? 0);
    const months = Number(rec.useful_life_months ?? 60);
    if ((rec.depreciation_method as string) === "straight_line") {
      annualDepreciation += ((price - residual) / months) * 12;
    }
  }
  annualDepreciation = Math.round(annualDepreciation * 100) / 100;

  const grossProfit = totalRevenue - cogs;
  const otherExpenses = sumLine("other_expenses");
  const operatingExpenses = otherExpenses + payrollTotal + payrollEmployerContributions + claimsTotal + loanInterestTotal + annualDepreciation;
  const netProfit = grossProfit - operatingExpenses;

  type MonthData = {
    revenue: number; cogs: number; payroll: number; claims: number; other_expenses: number;
    loan_interest: number; depreciation: number; net: number;
  };
  const months: Record<string, MonthData> = {};
  for (let m = 1; m <= 12; m++) {
    const key = String(m).padStart(2, "0");
    months[key] = { revenue: 0, cogs: 0, payroll: 0, claims: 0, other_expenses: 0, loan_interest: 0, depreciation: 0, net: 0 };
  }

  for (const p of paymentLines) {
    if (p.month && months[p.month]) months[p.month][p.line] += p.amount;
  }

  for (const po of receivedPOs ?? []) {
    const m = (po as { order_date: string | null }).order_date?.slice(5, 7);
    if (m && months[m]) months[m].cogs += Number(po.total);
  }

  for (const run of payrollRuns ?? []) {
    const ps = (run as Record<string, unknown>).period_start as string | undefined;
    const m = ps?.slice(5, 7);
    if (m && months[m]) {
      const items = (run as Record<string, unknown>).payroll_items as Array<Record<string, number>> | undefined;
      for (const item of items ?? []) {
        months[m].payroll += Number(item.net_pay ?? 0) + Number(item.epf_employer ?? 0) + Number(item.socso_employer ?? 0) + Number(item.eis_employer ?? 0);
      }
    }
  }

  for (const c of settledClaims ?? []) {
    const sa = (c as Record<string, unknown>).settled_at as string | undefined;
    const m = sa?.slice(5, 7);
    if (m && months[m]) months[m].claims += claimCost(c);
  }

  for (const lp of loanPayments ?? []) {
    const rec = lp as Record<string, unknown>;
    const dt = rec.payment_date as string | undefined;
    const m = dt?.slice(5, 7);
    if (m && months[m]) months[m].loan_interest += Number(rec.interest_portion ?? 0);
  }

  const monthlyDep = annualDepreciation / 12;
  for (const m of Object.keys(months)) {
    months[m].depreciation = Math.round(monthlyDep * 100) / 100;
  }

  for (const m of Object.keys(months)) {
    const d = months[m];
    d.net = d.revenue - d.cogs - d.payroll - d.claims - d.other_expenses - d.loan_interest - d.depreciation;
  }

  const revenueBySource: Record<string, number> = {};
  for (const p of paymentLines) {
    if (p.line === "revenue") revenueBySource[p.source] = (revenueBySource[p.source] || 0) + p.amount;
  }

  const claimsByCategory: Record<string, number> = {};
  for (const c of settledClaims ?? []) {
    const cat = (c as Record<string, unknown>).expense_category as string || "other";
    claimsByCategory[cat] = (claimsByCategory[cat] || 0) + claimCost(c);
  }

  return NextResponse.json({
    year,
    // The period actually covered — `year` alone is misleading once an
    // explicit from/to range is supplied.
    period: { from: startDate, to: endDate },
    filters: {
      project_id: filterProjectId ?? null,
      service_job_id: filterServiceJobId ?? null,
    },
    summary: {
      total_revenue: totalRevenue,
      cogs,
      gross_profit: grossProfit,
      gross_margin_pct: totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0,
      operating_expenses: operatingExpenses,
      payroll_expense: payrollTotal + payrollEmployerContributions,
      claims_expense: claimsTotal,
      other_expenses: otherExpenses,
      net_profit: netProfit,
      net_margin_pct: totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0,
    },
    monthly: months,
    delivered_so_value: (deliveredOrders ?? []).reduce((s, r) => s + Number(r.total), 0),
    expense_breakdown: {
      payroll_net_pay: payrollTotal,
      payroll_employer_contributions: payrollEmployerContributions,
      claims_by_category: claimsByCategory,
      revenue_by_source: revenueBySource,
      loan_interest: loanInterestTotal,
      depreciation: annualDepreciation,
    },
  });
}
