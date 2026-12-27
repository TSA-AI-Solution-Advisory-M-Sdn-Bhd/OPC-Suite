import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireClaimScope } from "@/lib/auth/claimScope";
import { getAdminClient } from "@/lib/supabase/admin";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const adminDb = getAdminClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const {
    settlement_type = "refund",
    amount,
    payment_method,
    reference,
    inventory_item_id,
    qty_returned,
    notes,
  } = body;

  const { data: claim } = await supabase
    .from("claims")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!claim) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

  const scopeGuard = await requireClaimScope(req, claim.claim_type, "write");
  if (scopeGuard) return scopeGuard;
  if (!["draft", "submitted", "under_review", "approved"].includes(claim.status)) {
    return NextResponse.json({ error: `Cannot settle claim with status '${claim.status}'` }, { status: 400 });
  }

  // Ensure amount_approved is set before settling
  if (!claim.amount_approved) {
    await adminDb.from("claims").update({ amount_approved: claim.amount_claimed }).eq("id", id);
    claim.amount_approved = claim.amount_claimed;
  }

  const settleAmount = amount ?? claim.amount_approved ?? claim.amount_claimed;

  const { data: settlement, error: settleErr } = await adminDb
    .from("claim_settlements")
    .insert({
      claim_id: id,
      user_id: user.id,
      settlement_type,
      amount: settleAmount,
      currency: claim.currency,
      payment_method: payment_method || null,
      reference: reference || null,
      inventory_item_id: inventory_item_id || null,
      qty_returned: qty_returned || null,
      notes: notes || null,
    })
    .select()
    .single();

  if (settleErr) return NextResponse.json({ error: settleErr.message }, { status: 500 });

  // Pull automation toggles once — defaults to ON (skip side-effect only if user explicitly set false)
  const { data: autoProfile } = await supabase
    .from("user_profiles")
    .select("automation_settings")
    .eq("id", user.id)
    .maybeSingle();
  const autoSettings =
    (autoProfile?.automation_settings as Record<string, unknown> | null | undefined) ?? {};
  const autoRestock = autoSettings.auto_restock_on_return !== false;
  const autoNotify = autoSettings.auto_notify_claim_status !== false;

  // Handle settlement side effects
  if (
    settlement_type === "return_to_stock" &&
    inventory_item_id &&
    qty_returned &&
    autoRestock
  ) {
    // Restock
    const { data: invItem } = await adminDb
      .from("inventory_items")
      .select("on_hand_qty")
      .eq("id", inventory_item_id)
      .single();

    if (invItem) {
      const newQty = Number(invItem.on_hand_qty) + Number(qty_returned);
      await adminDb.from("inventory_items").update({ on_hand_qty: newQty }).eq("id", inventory_item_id);
      await adminDb.from("inventory_movements").insert({
        user_id: user.id,
        item_id: inventory_item_id,
        type: "in",
        qty: qty_returned,
        qty_before: Number(invItem.on_hand_qty),
        qty_after: newQty,
        source_type: "claim",
        source_id: id,
        notes: `Return stock from claim ${claim.claim_number}`,
      });
    }
  }

  // Cash-out side effect — only when this claim is paid out-of-band
  // (i.e. `reimbursement_method = 'direct'`). Payroll-mode claims must
  // NOT write a payment_records row here, otherwise the next payroll
  // run will fold the same amount into `payroll_items.allowances` and
  // we end up paying the employee twice. The payroll run itself is
  // what produces the cash outflow for those claims.
  if (
    ["refund", "reimbursement"].includes(settlement_type) &&
    settleAmount > 0 &&
    claim.reimbursement_method !== "payroll"
  ) {
    await adminDb.from("payment_records").insert({
      user_id: user.id,
      direction: "outbound",
      source_type: "manual",
      source_id: claim.id,
      contact_id: claim.contact_id || null,
      project_id: claim.project_id || null,
      amount: settleAmount,
      currency: claim.currency,
      method: payment_method || "cash",
      paid_at: new Date().toISOString().slice(0, 10),
      reference: reference || `CLM-${claim.claim_number}`,
      notes: `Claim ${settlement_type}: ${claim.claim_number}`,
    });
  }

  // Mark claim settled
  await adminDb
    .from("claims")
    .update({ status: "settled", settled_at: new Date().toISOString(), settled_by: user.email })
    .eq("id", id);

  // Log event
  await adminDb.from("claim_events").insert({
    claim_id: id,
    user_id: user.id,
    event_type: "settled",
    from_status: claim.status,
    to_status: "settled",
    notes: `Settlement: ${settlement_type} — ${claim.currency} ${settleAmount}`,
  });

  // Notify (gated by automation_settings.auto_notify_claim_status)
  if (autoNotify) {
    await adminDb.from("user_notifications").insert({
      user_id: user.id,
      title: `Claim Settled: ${claim.claim_number}`,
      body: `${settlement_type} of ${claim.currency} ${settleAmount} processed`,
      type: "claims",
      link: claim.claim_type === "employee" ? `/dashboard/expense-claims/${id}` : `/dashboard/returns/${id}`,
    });
  }

  return NextResponse.json({ success: true, settlement });
}
