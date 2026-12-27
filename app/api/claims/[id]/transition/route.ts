import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireClaimScope } from "@/lib/auth/claimScope";
import { getAdminClient } from "@/lib/supabase/admin";

// Solo / OPC mental model: nobody approves their own claims. The "review" loop
// from older versions has been collapsed so a claim only has three meaningful
// states — draft (still editing), settled (paid / reimbursed), and cancelled.
// Legacy values are still accepted as starting points so historical rows keep
// working, but new transitions can only land on `settled` or `cancelled`.
const VALID_TRANSITIONS: Record<string, string[]> = {
  draft:        ["settled", "cancelled"],
  submitted:    ["settled", "cancelled"],
  under_review: ["settled", "cancelled"],
  approved:     ["settled", "cancelled"],
  settled:      [],
  cancelled:    [],
  rejected:     [],
};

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
  const { to_status, notes } = body;

  const { data: claim, error: fetchErr } = await supabase
    .from("claims")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !claim) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

  const scopeGuard = await requireClaimScope(req, claim.claim_type, "write");
  if (scopeGuard) return scopeGuard;

  const allowed = VALID_TRANSITIONS[claim.status] || [];
  if (!allowed.includes(to_status)) {
    // Spell out the workflow. The previous message ("Cannot transition from
    // draft to submitted") read like a bug to anyone expecting the old
    // multi-step approval chain, when in fact that chain was removed on
    // purpose — see the comment on VALID_TRANSITIONS above.
    const detail =
      allowed.length === 0
        ? `A claim that is already ${claim.status} is final and cannot be moved to another status.`
        : `From ${claim.status} a claim can only move to: ${allowed.join(" or ")}. ` +
          "OPC has no separate approval step — a claim goes straight from draft " +
          "to settled (paid) or cancelled.";
    return NextResponse.json(
      { error: `Cannot transition a claim from ${claim.status} to ${to_status}. ${detail}` },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = { status: to_status };

  if (to_status === "settled") {
    updates.settled_by = user.email;
    updates.settled_at = now;
    if (!claim.amount_approved) {
      // For solo workflows the claimed amount IS the approved amount — there
      // is no separate reviewer to discount it.
      updates.amount_approved = claim.amount_claimed;
    }
  }

  const { data: updated, error: updateErr } = await supabase
    .from("claims")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 });

  // Log event
  await adminDb.from("claim_events").insert({
    claim_id: id,
    user_id: user.id,
    event_type: "status_change",
    from_status: claim.status,
    to_status,
    notes: notes || null,
  });

  // The old multi-stage approval loop is gone (solo users were approving their
  // own claims, which served no purpose). We still notify on the final state
  // so anyone subscribed to claim updates sees the outcome.
  const effectiveStatus = to_status;

  const notifyOn = ["settled", "cancelled"];
  if (notifyOn.includes(effectiveStatus)) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("automation_settings")
      .eq("id", user.id)
      .maybeSingle();
    const automation = (profile?.automation_settings ?? {}) as Record<string, unknown>;
    const autoNotify = automation.auto_notify_claim_status !== false;

    if (autoNotify) {
      await adminDb.from("user_notifications").insert({
        user_id: user.id,
        title: `Claim ${effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1)}: ${claim.claim_number}`,
        body: notes || `${claim.title} — ${effectiveStatus}`,
        type: claim.claim_type === "employee" ? "expense_claims" : "returns",
        link: claim.claim_type === "employee" ? `/dashboard/expense-claims/${id}` : `/dashboard/returns/${id}`,
      });
    }
  }

  return NextResponse.json(updated);
}
