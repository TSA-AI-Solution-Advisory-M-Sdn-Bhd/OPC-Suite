import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: run, error } = await supabase
    .from("payroll_runs")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: items } = await supabase
    .from("payroll_items")
    .select("*, employees(id, name, employee_id, position, department)")
    .eq("payroll_run_id", id)
    .order("employees(name)");

  return NextResponse.json({ ...run, items: items ?? [] });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();

  // Recalculate totals if completing the run
  if (body.status === "completed") {
    const { data: items } = await supabase
      .from("payroll_items")
      .select("gross, epf_employee, socso_employee, eis_employee, pcb_tax, other_deductions, net_pay")
      .eq("payroll_run_id", id);

    if (items) {
      const total_gross = items.reduce((s, i) => s + Number(i.gross), 0);
      const total_deductions = items.reduce((s, i) =>
        s + Number(i.epf_employee) + Number(i.socso_employee) + Number(i.eis_employee) + Number(i.pcb_tax) + Number(i.other_deductions), 0);
      const total_net = items.reduce((s, i) => s + Number(i.net_pay), 0);
      body.total_gross = Math.round(total_gross * 100) / 100;
      body.total_deductions = Math.round(total_deductions * 100) / 100;
      body.total_net = Math.round(total_net * 100) / 100;
      body.run_date = new Date().toISOString().split("T")[0];
    }
  }

  const { data, error } = await supabase
    .from("payroll_runs")
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

/**
 * Delete a payroll run and its line items.
 *
 * The delicate part is expense claims. `create_payroll_run` folds any
 * payroll-mode claim into an employee's allowances and stamps the claim with
 * `payroll_item_id` + `status = 'settled'`. That FK is `ON DELETE SET NULL`,
 * so cascading the run's items would leave the claim marked settled with a
 * null pointer — and the run-creation query only excludes cancelled/rejected
 * claims, so the very next run would pick it up and pay the employee twice.
 *
 * We therefore un-settle those claims explicitly, before the delete, and log a
 * claim_event so the reversal is auditable.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: run } = await supabase
    .from("payroll_runs")
    .select("id, status, period_start, period_end")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!run) return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });

  const { data: items } = await supabase
    .from("payroll_items")
    .select("id")
    .eq("payroll_run_id", id);

  const itemIds = (items ?? []).map((i: { id: string }) => i.id);
  let claimsReverted = 0;

  if (itemIds.length > 0) {
    const admin = getAdminClient();

    const { data: linkedClaims } = await admin
      .from("claims")
      .select("id, claim_number, payroll_item_id")
      .eq("user_id", user.id)
      .in("payroll_item_id", itemIds);

    for (const claim of linkedClaims ?? []) {
      const { data: reverted } = await admin
        .from("claims")
        .update({
          payroll_item_id: null,
          status: "draft",
          settled_at: null,
          settled_by: null,
        })
        .eq("id", claim.id)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle();

      if (!reverted) continue;
      claimsReverted += 1;

      await admin.from("claim_events").insert({
        claim_id: claim.id,
        user_id: user.id,
        event_type: "payroll_unlinked",
        notes:
          `Payroll run ${id} (${run.period_start} → ${run.period_end}) was deleted; ` +
          "this claim was returned to draft so it is not treated as paid.",
      });
    }
  }

  // payroll_items cascade via the run FK.
  const { error } = await supabase
    .from("payroll_runs")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    success: true,
    deleted_items: itemIds.length,
    claims_reverted: claimsReverted,
  });
}
