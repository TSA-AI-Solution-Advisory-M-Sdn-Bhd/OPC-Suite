import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { sanitizeHrmBody } from "@/lib/hrm/sanitize";
import { PAY_COMPONENT_WRITABLE_FIELDS } from "@/lib/hrm/payComponents";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/** Confirms the employee belongs to the caller before touching its components. */
async function ownsEmployee(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  employeeId: string,
  userId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("employees")
    .select("id")
    .eq("id", employeeId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "hrm.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  if (!(await ownsEmployee(supabase, id, user.id))) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const activeOnly = searchParams.get("active_only");

  let query = supabase
    .from("employee_pay_components")
    .select("*")
    .eq("user_id", user.id)
    .eq("employee_id", id)
    .order("created_at", { ascending: false });

  if (kind) query = query.eq("kind", kind);
  if (activeOnly === "true") query = query.eq("is_active", true);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "hrm.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  if (!(await ownsEmployee(supabase, id, user.id))) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const raw = (await request.json()) as Record<string, unknown>;
  const writable = new Set<string>(PAY_COMPONENT_WRITABLE_FIELDS);
  const unknown = Object.keys(raw).filter((k) => !writable.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      { error: `Unknown or read-only fields: ${unknown.join(", ")}` },
      { status: 400 }
    );
  }

  const body = sanitizeHrmBody(raw) as Record<string, unknown>;

  const label = body.label;
  if (typeof label !== "string" || !label.trim()) {
    return NextResponse.json({ error: "label is required" }, { status: 400 });
  }
  const amount = Number(body.amount ?? 0);
  if (!Number.isFinite(amount) || amount < 0) {
    return NextResponse.json({ error: "amount must be a number of 0 or more" }, { status: 400 });
  }
  const kind = (body.kind as string | undefined) ?? "allowance";
  if (kind !== "allowance" && kind !== "incentive") {
    return NextResponse.json(
      { error: "kind must be 'allowance' or 'incentive'" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("employee_pay_components")
    .insert({
      user_id: user.id,
      employee_id: id,
      kind,
      label: label.trim(),
      amount,
      recurring: body.recurring === undefined ? true : Boolean(body.recurring),
      effective_from: (body.effective_from as string | null | undefined) ?? null,
      effective_to: (body.effective_to as string | null | undefined) ?? null,
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
      notes: (body.notes as string | null | undefined) ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
