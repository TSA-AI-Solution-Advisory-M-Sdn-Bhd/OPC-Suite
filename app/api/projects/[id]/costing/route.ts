import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  // Planned costs
  const { data: costItems } = await supabase
    .from("project_cost_items")
    .select("category, estimated_amount, actual_amount")
    .eq("project_id", id)
    .eq("user_id", user.id);

  const planned: Record<string, number> = {};
  let totalPlanned = 0;
  let totalCostItemActual = 0;
  for (const ci of costItems ?? []) {
    const cat = ci.category || "other";
    planned[cat] = (planned[cat] || 0) + Number(ci.estimated_amount);
    totalPlanned += Number(ci.estimated_amount);
    totalCostItemActual += Number(ci.actual_amount);
  }

  const { data: payments } = await supabase
    .from("payment_records")
    .select("id, amount, direction, notes, paid_at, method, source_type, reference")
    .eq("project_id", id)
    .eq("user_id", user.id);

  let actualPaymentsOut = 0;
  let revenue = 0;
  for (const p of payments ?? []) {
    // Purchase orders and claims are added below from their own records, so
    // the payments that settle them must not count as a second cost.
    if (p.source_type === "purchase_order" || p.source_type === "claim") continue;
    if (p.direction === "inbound") revenue += Number(p.amount);
    else if (p.source_type === "sales_order") revenue -= Number(p.amount);
    else actualPaymentsOut += Number(p.amount);
  }

  // Claims tagged to project
  const { data: claims } = await supabase
    .from("claims")
    .select("id, claim_number, title, amount_claimed, amount_approved, status")
    .eq("project_id", id)
    .eq("user_id", user.id)
    .in("status", ["approved", "settled"]);

  const actualClaims = (claims ?? []).reduce((s, c) => s + Number(c.amount_approved ?? c.amount_claimed), 0);

  // Purchase orders tagged to project
  const { data: pos } = await supabase
    .from("purchase_orders")
    .select("id, po_number, total, status, suppliers(name), purchase_order_items(description, qty, unit_price, item_id, inventory_items(name, average_cost))")
    .eq("project_id", id)
    .eq("user_id", user.id);

  const actualPurchases = (pos ?? []).reduce((s, po) => s + Number(po.total ?? 0), 0);

  // Journal entry lines tagged to project (expense debits)
  const { data: journalLines } = await supabase
    .from("journal_entry_lines")
    .select("id, debit, credit, description, accounts(code, name, type)")
    .eq("project_id", id)
    .eq("user_id", user.id);

  const journalExpenses = (journalLines ?? [])
    .filter((l) => (l.accounts as { type?: string } | null)?.type === "expense")
    .reduce((s, l) => s + Number(l.debit ?? 0), 0);

  // Time entries for labor cost
  const { data: timeEntries } = await supabase
    .from("project_time_entries")
    .select("hours, billable")
    .eq("project_id", id)
    .eq("user_id", user.id);

  const totalHours = (timeEntries ?? []).reduce((s, t) => s + Number(t.hours), 0);
  const billableHours = (timeEntries ?? []).filter((t) => t.billable).reduce((s, t) => s + Number(t.hours), 0);

  // Service jobs linked to this project
  const { data: serviceJobs } = await supabase
    .from("service_jobs")
    .select("id, title, status, service_type, scheduled_date, actual_start, actual_end")
    .eq("project_id", id)
    .eq("user_id", user.id);

  // Quotations linked to this project
  const { data: quotations } = await supabase
    .from("quotations")
    .select("id, quotation_number, title, status, total, currency")
    .eq("project_id", id)
    .eq("user_id", user.id);

  // Tax invoices linked to this project
  const { data: taxInvoices } = await supabase
    .from("tax_invoices")
    .select("id, invoice_number, total, govt_status, invoice_date")
    .eq("project_id", id)
    .eq("user_id", user.id);

  const totalActual = actualPaymentsOut + actualClaims + actualPurchases + journalExpenses + totalCostItemActual;
  const profit = revenue - totalActual;
  const budgetVariance = totalPlanned - totalActual;

  supabase
    .from("projects")
    .update({ budget_actual: totalActual })
    .eq("id", id)
    .eq("user_id", user.id)
    .then(() => {});

  return NextResponse.json({
    planned,
    total_planned: totalPlanned,
    actual_payments_out: actualPaymentsOut,
    actual_claims: actualClaims,
    actual_purchases: actualPurchases,
    actual_cost_items: totalCostItemActual,
    journal_expenses: journalExpenses,
    total_actual: totalActual,
    revenue,
    profit,
    budget_variance: budgetVariance,
    total_hours: totalHours,
    billable_hours: billableHours,
    payments: payments ?? [],
    claims: claims ?? [],
    purchase_orders: pos ?? [],
    journal_lines: journalLines ?? [],
    service_jobs: serviceJobs ?? [],
    quotations: quotations ?? [],
    tax_invoices: taxInvoices ?? [],
  });
}
