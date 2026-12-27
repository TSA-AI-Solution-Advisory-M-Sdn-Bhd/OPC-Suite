import { NextRequest, NextResponse } from "next/server";
import { requireClaimScope } from "@/lib/auth/claimScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;

  const { data, error } = await supabase
    .from("claims")
    .select(`
      *,
      projects(id, title),
      claim_lines(*),
      claim_events(*),
      claim_attachments(*),
      claim_settlements(*)
    `)
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 404 });

  const readGuard = await requireClaimScope(_req, data?.claim_type, "read");
  if (readGuard) return readGuard;

  return NextResponse.json(data);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const body = await req.json();

  // Edit-lock policy: a claim becomes immutable once it is settled or
  // has been folded into a payroll run. Either condition means the
  // money has already been earmarked for payout (or actually paid),
  // and editing the amount/employee/category afterwards would let the
  // numbers drift out of sync with payment_records / payroll_items.
  // Cancelled and rejected claims are also frozen because there is no
  // reason to mutate them post-hoc.
  const { data: existing, error: fetchErr } = await supabase
    .from("claims")
    .select("status, payroll_item_id, claim_type")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

  const writeGuard = await requireClaimScope(req, existing.claim_type, "write");
  if (writeGuard) return writeGuard;

  const isLocked =
    existing.payroll_item_id !== null ||
    ["settled", "cancelled", "rejected"].includes(existing.status);
  if (isLocked) {
    return NextResponse.json(
      {
        error:
          existing.payroll_item_id !== null
            ? "This claim has already been paid out via payroll and cannot be edited."
            : `This claim is ${existing.status} and cannot be edited.`,
      },
      { status: 423 } // Locked
    );
  }

  const allowedFields = [
    "title", "description", "claim_reason", "amount_claimed", "amount_approved",
    "claimant_name", "claimant_email", "contact_id", "supplier_id", "employee_id",
    "internal_notes", "currency", "project_id",
    "receipt_image_url", "merchant_name", "expense_date", "expense_category",
    "reimbursement_method",
  ];

  const updates: Record<string, unknown> = {};
  for (const key of allowedFields) {
    if (key in body) updates[key] = body[key];
  }

  // Mirror the POST validator — never let an arbitrary string through
  // to the CHECK constraint.
  if (
    "reimbursement_method" in updates &&
    updates.reimbursement_method !== "direct" &&
    updates.reimbursement_method !== "payroll"
  ) {
    return NextResponse.json(
      { error: "reimbursement_method must be 'direct' or 'payroll'" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("claims")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;

  // Only allow deleting draft claims
  const { data: claim } = await supabase
    .from("claims")
    .select("status, claim_type")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!claim) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const deleteGuard = await requireClaimScope(_req, claim.claim_type, "write");
  if (deleteGuard) return deleteGuard;

  if (claim.status !== "draft") {
    return NextResponse.json({ error: "Only draft claims can be deleted" }, { status: 400 });
  }

  const { error } = await supabase.from("claims").delete().eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
