import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPayrollAdapter } from "@/modules/payroll/adapters";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import {
  componentsForPeriod,
  sumComponents,
  toBreakdown,
  hasBreakdownColumn,
  type AllowanceBreakdownEntry,
} from "@/lib/hrm/payComponents";

export async function GET() {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("payroll_runs")
    .select("*")
    .eq("user_id", user.id)
    .order("period_start", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

/**
 * Columns a client may set when opening a payroll run. The totals are summed
 * from the payroll_items this route generates, and `status` always starts at
 * "draft", so neither is accepted from the caller.
 */
const RUN_WRITABLE_FIELDS = new Set(["period_start", "period_end", "run_date", "notes"]);

export async function POST(request: NextRequest) {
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

  const unknown = Object.keys(body).filter((k) => !RUN_WRITABLE_FIELDS.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      {
        error: `Unknown or read-only fields: ${unknown.join(", ")}. A pay period is expressed as period_start + period_end (YYYY-MM-DD); totals are derived from the generated payroll items.`,
      },
      { status: 400 }
    );
  }

  // period_start / period_end are both NOT NULL and there is no sensible
  // default for either, so validate up front rather than surfacing a raw
  // null-constraint violation.
  for (const field of ["period_start", "period_end"] as const) {
    const value = body[field];
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return NextResponse.json(
        { error: `${field} is required and must be a date in YYYY-MM-DD format` },
        { status: 400 }
      );
    }
  }
  if (body.period_end < body.period_start) {
    return NextResponse.json(
      { error: "period_end must be on or after period_start" },
      { status: 400 }
    );
  }

  const { data: run, error: runError } = await supabase
    .from("payroll_runs")
    .insert({ ...body, user_id: user.id, status: "draft" })
    .select()
    .single();

  if (runError) return NextResponse.json({ error: runError.message }, { status: 500 });

  const { data: employees } = await supabase
    .from("employees")
    .select("id, basic_salary")
    .eq("user_id", user.id)
    .eq("status", "active");

  if (employees && employees.length > 0) {
    // Standing allowances and incentives defined in HRM, for the employees in
    // this run and the period it covers. Folded into gross *before* statutory
    // deductions are calculated, because EPF/SOCSO/PCB are all assessed on
    // gross pay — computing them off basic salary alone would under-deduct.
    const componentsByEmployee = await componentsForPeriod(
      supabase,
      user.id,
      employees.map((e) => e.id),
      run.period_start,
      run.period_end || run.period_start
    );

    // Migration 069 may not have been applied yet on this database. The
    // itemised breakdown is presentational — never let it stop a payroll run.
    const canItemise = await hasBreakdownColumn(supabase);

    const items = employees.map((emp) => {
      const components = componentsByEmployee[emp.id] ?? [];
      const componentTotal = sumComponents(components);
      const gross = Number(emp.basic_salary) + componentTotal;
      const result = adapter.calculateDeductions(gross);

      const legacyEpfEe   = result.employee.epf_employee   ?? 0;
      const legacySocsoEe = result.employee.socso_employee  ?? 0;
      const legacyEisEe   = result.employee.eis_employee    ?? 0;
      const legacyPcb     = result.employee.pcb_tax         ?? 0;
      const legacyEpfEr   = result.employer.epf_employer    ?? 0;
      const legacySocsoEr = result.employer.socso_employer   ?? 0;
      const legacyEisEr   = result.employer.eis_employer     ?? 0;

      return {
        payroll_run_id: run.id,
        employee_id: emp.id,
        basic_salary: Number(emp.basic_salary),
        overtime: 0,
        allowances: componentTotal,
        ...(canItemise
          ? { allowance_breakdown: toBreakdown(components) as unknown as never }
          : {}),
        gross,
        epf_employee: legacyEpfEe,
        epf_employer: legacyEpfEr,
        socso_employee: legacySocsoEe,
        socso_employer: legacySocsoEr,
        eis_employee: legacyEisEe,
        eis_employer: legacyEisEr,
        pcb_tax: legacyPcb,
        other_deductions: 0,
        net_pay: Math.round((gross - result.total_employee_deductions) * 100) / 100,
        deductions: result.employee,
        employer_deductions: result.employer,
        country_code: countryCode,
      };
    });

    const { data: insertedItems, error: itemsError } = await supabase
      .from("payroll_items")
      .insert(items)
      .select("id, employee_id, allowances, net_pay");
    if (itemsError) {
      return NextResponse.json({ error: itemsError.message }, { status: 500 });
    }

    // Auto-link claims that have been queued for payroll. We look at
    // all unpaid `reimbursement_method = 'payroll'` claims for each
    // employee whose expense_date falls on or before the period end.
    // Crucially we do NOT filter by `settled_at` between period dates —
    // a claim approved last month but missed by the previous run still
    // belongs in this run's allowances. The `payroll_item_id IS NULL`
    // check is what prevents double-inclusion across runs.
    //
    // We use the admin client here because the partial index lookup +
    // the optimistic-lock UPDATE both want to bypass RLS round-trips,
    // and we've already authenticated the user above.
    const admin = getAdminClient();
    const periodEnd = run.period_end || run.period_start;

    // Mark non-recurring components as consumed by the item that just paid
    // them. Same optimistic-lock shape as the claims loop below: the
    // `consumed_by_item_id IS NULL` predicate means a component can only ever
    // be stamped once, even if two runs are created concurrently.
    for (const insertedItem of insertedItems ?? []) {
      const paid = componentsByEmployee[insertedItem.employee_id] ?? [];
      for (const component of paid) {
        if (component.recurring) continue;
        await admin
          .from("employee_pay_components")
          .update({ consumed_by_item_id: insertedItem.id })
          .eq("id", component.id)
          .eq("user_id", user.id)
          .is("consumed_by_item_id", null);
      }
    }

    for (const insertedItem of insertedItems ?? []) {
      // Only pull claims that the partial index `idx_claims_pending_payroll`
      // can serve directly: payroll-mode, not yet allocated, not
      // cancelled/rejected, expense_date on or before this period.
      const { data: pendingClaims } = await admin
        .from("claims")
        .select("id, title, amount_approved, amount_claimed, claim_number")
        .eq("user_id", user.id)
        .eq("claim_type", "employee")
        .eq("employee_id", insertedItem.employee_id)
        .eq("reimbursement_method", "payroll")
        .is("payroll_item_id", null)
        .not("status", "in", "(cancelled,rejected)")
        .lte("expense_date", periodEnd);

      if (!pendingClaims?.length) continue;

      // Try to claim each row by stamping payroll_item_id with our
      // optimistic lock (`WHERE payroll_item_id IS NULL`). Postgres
      // returns the rows it actually wrote, so even under a parallel
      // run we never count the same claim twice — whichever request
      // updates first wins, the other gets an empty array back.
      let totalReimbursement = 0;
      const claimedIds: string[] = [];
      for (const claim of pendingClaims) {
        const { data: stamped } = await admin
          .from("claims")
          .update({
            payroll_item_id: insertedItem.id,
            status: "settled",
            settled_at: new Date().toISOString(),
            settled_by: user.email,
          })
          .eq("id", claim.id)
          .is("payroll_item_id", null)
          .select("id")
          .maybeSingle();

        if (!stamped) continue; // lost the race, another run claimed it
        const amount = Number(
          claim.amount_approved ?? claim.amount_claimed ?? 0
        );
        if (amount > 0) {
          totalReimbursement += amount;
          claimedIds.push(claim.id);

          await admin.from("claim_events").insert({
            claim_id: claim.id,
            user_id: user.id,
            event_type: "payroll_linked",
            notes: `Paid via payroll run ${run.id} (${run.period_start} → ${periodEnd}) — ${amount}`,
          });
        }
      }

      if (totalReimbursement > 0) {
        // Keep the payslip's itemisation honest: the components are already
        // listed, so append the reimbursements that made up the rest.
        // The component entries this item was created with — we already have
        // them in memory, so there is no need to read the column back.
        const existingBreakdown: AllowanceBreakdownEntry[] = toBreakdown(
          componentsByEmployee[insertedItem.employee_id] ?? []
        );
        const claimEntries: AllowanceBreakdownEntry[] = pendingClaims
          .filter((c) => claimedIds.includes(c.id))
          .map((c) => ({
            source: "claim" as const,
            label: `${c.claim_number} — ${c.title}`,
            amount: Number(c.amount_approved ?? c.amount_claimed ?? 0),
            ref_id: c.id,
          }));

        await admin
          .from("payroll_items")
          .update({
            allowances:
              Number(insertedItem.allowances ?? 0) + totalReimbursement,
            ...(canItemise
              ? {
                  allowance_breakdown: [
                    ...existingBreakdown,
                    ...claimEntries,
                  ] as unknown as never,
                }
              : {}),
            net_pay:
              Math.round(
                (Number(insertedItem.net_pay ?? 0) + totalReimbursement) * 100
              ) / 100,
          })
          .eq("id", insertedItem.id);
      }

      if (claimedIds.length === 0 && pendingClaims.length > 0) {
        // Race-loss path: log it so a sysadmin can spot if multiple
        // runs are accidentally being created in parallel.
        console.info(
          `[payroll/runs] ${pendingClaims.length} candidate claims for employee ${insertedItem.employee_id} were already claimed by another run`
        );
      }
    }
  }

  return NextResponse.json(run, { status: 201 });
}
