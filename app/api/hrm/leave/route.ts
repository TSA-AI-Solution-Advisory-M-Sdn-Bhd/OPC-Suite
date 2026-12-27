import { NextRequest, NextResponse } from "next/server";
import { countLeaveDays } from "@/lib/hrm/leaveDays";
import { deductLeaveBalance } from "@/lib/hrm/leaveBalance";
import { sanitizeHrmBody } from "@/lib/hrm/sanitize";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const employee_id = searchParams.get("employee_id");

  let query = supabase
    .from("leave_requests")
    .select("*, employees(id, name, employee_id)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);
  if (employee_id) query = query.eq("employee_id", employee_id);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = await request.json();
  const body = sanitizeHrmBody(raw as Record<string, unknown>);

  // Authoritative day count — overrides anything the client sent.
  // Pulls the company country to exclude local public holidays.
  let days = body.days;
  if (body.start_date && body.end_date) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("company_country_code, country_code")
      .eq("id", user.id)
      .maybeSingle();
    const country = profile?.company_country_code || profile?.country_code || null;
    days = countLeaveDays(body.start_date, body.end_date, {
      country,
      includeWeekends: body.include_weekends === true,
      includeHolidays: body.include_holidays === true,
    });
  }

  // Solo / OPC workflow: leave is recorded, not approved. New entries land
  // straight in "approved" so the calendar and balance counters update
  // immediately. The schema still allows "pending"/"rejected" for legacy
  // rows, but the UI never produces them anymore.
  const status: string = body.status === "cancelled" ? "cancelled" : "approved";

  const { data, error } = await supabase
    .from("leave_requests")
    .insert({ ...body, days, user_id: user.id, status })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Deduct balance immediately for approved entries (gated by
  // automation_settings.auto_leave_deduct, default ON). Previously this lived
  // in PATCH and waited for a pending→approved transition that never happened
  // under the OPC workflow, so balances silently never decremented. Now it
  // fires at create time.
  if (data?.status === "approved") {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("automation_settings")
      .eq("id", user.id)
      .maybeSingle();
    const autoDeduct =
      (profile?.automation_settings as Record<string, unknown> | null | undefined)
        ?.auto_leave_deduct !== false;

    if (autoDeduct) {
      await deductLeaveBalance(supabase, {
        user_id: user.id,
        employee_id: data.employee_id,
        leave_type: data.leave_type,
        days: Number(data.days),
        start_date: data.start_date,
      });
    }
  }

  return NextResponse.json(data, { status: 201 });
}
