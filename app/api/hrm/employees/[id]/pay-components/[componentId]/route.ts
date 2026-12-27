import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { sanitizeHrmBody } from "@/lib/hrm/sanitize";
import { PAY_COMPONENT_WRITABLE_FIELDS } from "@/lib/hrm/payComponents";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

type Params = { params: Promise<{ id: string; componentId: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  const guard = await requireScope(request, "hrm.write");
  if (guard) return guard;
  const { id, componentId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = (await request.json()) as Record<string, unknown>;
  const writable = new Set<string>(PAY_COMPONENT_WRITABLE_FIELDS);
  const unknown = Object.keys(raw).filter((k) => !writable.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      { error: `Unknown or read-only fields: ${unknown.join(", ")}` },
      { status: 400 }
    );
  }

  if ("kind" in raw && raw.kind !== "allowance" && raw.kind !== "incentive") {
    return NextResponse.json(
      { error: "kind must be 'allowance' or 'incentive'" },
      { status: 400 }
    );
  }
  if ("amount" in raw) {
    const amount = Number(raw.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      return NextResponse.json({ error: "amount must be a number of 0 or more" }, { status: 400 });
    }
    raw.amount = amount;
  }

  // A one-off that has already been paid is frozen — editing the amount after
  // the fact would put the component out of step with the payslip that paid it.
  const { data: existing } = await supabase
    .from("employee_pay_components")
    .select("consumed_by_item_id")
    .eq("id", componentId)
    .eq("employee_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) return NextResponse.json({ error: "Pay component not found" }, { status: 404 });
  if (existing.consumed_by_item_id) {
    return NextResponse.json(
      {
        error:
          "This one-off component has already been paid through a payroll run and can no longer be edited. Delete the payroll run first, or add a new component.",
      },
      { status: 423 }
    );
  }

  const body = sanitizeHrmBody(raw);

  const { data, error } = await supabase
    .from("employee_pay_components")
    .update(body)
    .eq("id", componentId)
    .eq("employee_id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const guard = await requireScope(request, "hrm.write");
  if (guard) return guard;
  const { id, componentId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: existing } = await supabase
    .from("employee_pay_components")
    .select("consumed_by_item_id")
    .eq("id", componentId)
    .eq("employee_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) return NextResponse.json({ error: "Pay component not found" }, { status: 404 });
  if (existing.consumed_by_item_id) {
    return NextResponse.json(
      {
        error:
          "This one-off component has already been paid through a payroll run. Deleting it would leave the payslip unexplained — delete the payroll run instead, which reverses the payment.",
      },
      { status: 423 }
    );
  }

  const { error } = await supabase
    .from("employee_pay_components")
    .delete()
    .eq("id", componentId)
    .eq("employee_id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
