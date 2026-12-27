import { NextRequest, NextResponse } from "next/server";
import { getPayrollAdapter } from "@/modules/payroll/adapters";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("payroll_items")
    .select("*, employees(id, name, employee_id, position, department, bank_name, bank_account)")
    .eq("payroll_run_id", id)
    .order("employees(name)");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("country_code")
    .eq("id", user.id)
    .single();

  const countryCode = profile?.country_code || "MY";
  const adapter = getPayrollAdapter(countryCode);

  const body = await request.json();
  const { itemId, ...updates } = body;

  if (!itemId) return NextResponse.json({ error: "itemId required" }, { status: 400 });

  const ITEM_WRITABLE_FIELDS = new Set([
    "basic_salary", "overtime", "allowances", "allowance_breakdown", "other_deductions",
  ]);
  const unknown = Object.keys(updates).filter((k) => !ITEM_WRITABLE_FIELDS.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      {
        error: `Unknown or derived fields: ${unknown.join(", ")}. Gross, statutory deductions and net pay are recalculated from basic_salary, overtime and allowances.`,
      },
      { status: 400 }
    );
  }

  if (updates.basic_salary !== undefined || updates.overtime !== undefined || updates.allowances !== undefined) {
    // Merge against the stored row. Defaulting the untouched fields to 0 meant
    // that editing allowances alone silently dropped the employee's basic
    // salary out of gross — and with it their statutory deductions and net pay.
    const { data: current, error: currentErr } = await supabase
      .from("payroll_items")
      .select("basic_salary, overtime, allowances")
      .eq("id", itemId)
      .eq("payroll_run_id", id)
      .maybeSingle();

    if (currentErr) return NextResponse.json({ error: currentErr.message }, { status: 500 });
    if (!current) return NextResponse.json({ error: "Payroll item not found" }, { status: 404 });

    const basic = Number(updates.basic_salary ?? current.basic_salary ?? 0);
    const overtime = Number(updates.overtime ?? current.overtime ?? 0);
    const allowances = Number(updates.allowances ?? current.allowances ?? 0);
    updates.gross = Math.round((basic + overtime + allowances) * 100) / 100;

    const result = adapter.calculateDeductions(updates.gross);

    updates.epf_employee = result.employee.epf_employee ?? 0;
    updates.epf_employer = result.employer.epf_employer ?? 0;
    updates.socso_employee = result.employee.socso_employee ?? 0;
    updates.socso_employer = result.employer.socso_employer ?? 0;
    updates.eis_employee = result.employee.eis_employee ?? 0;
    updates.eis_employer = result.employer.eis_employer ?? 0;
    updates.deductions = result.employee;
    updates.employer_deductions = result.employer;
    updates.country_code = countryCode;
    updates.net_pay = Math.round((updates.gross - result.total_employee_deductions) * 100) / 100;
  }

  const { data, error } = await supabase
    .from("payroll_items")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", itemId)
    .eq("payroll_run_id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
