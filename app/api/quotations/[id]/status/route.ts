import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

type QuotationStatus = "draft" | "sent" | "viewed" | "accepted" | "rejected" | "expired" | "converted";

const VALID_TRANSITIONS: Record<QuotationStatus, QuotationStatus[]> = {
  draft: ["sent"],
  sent: ["viewed", "accepted", "rejected", "expired"],
  viewed: ["accepted", "rejected", "expired"],
  accepted: [],
  rejected: [],
  expired: [],
  converted: [],
};

const TIMESTAMP_MAP: Partial<Record<QuotationStatus, string>> = {
  sent: "sent_at",
  viewed: "viewed_at",
  accepted: "accepted_at",
  rejected: "rejected_at",
};

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireScope(req, "quotations.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const newStatus = body.status as QuotationStatus;

  if (!newStatus) {
    return NextResponse.json({ error: "Missing 'status' in request body" }, { status: 400 });
  }

  const allStatuses: QuotationStatus[] = ["draft", "sent", "viewed", "accepted", "rejected", "expired", "converted"];
  if (!allStatuses.includes(newStatus)) {
    return NextResponse.json({ error: `Invalid status: ${newStatus}` }, { status: 400 });
  }

  const { data: quotation, error: fetchErr } = await supabase
    .from("quotations")
    .select("status")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !quotation) {
    return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  }

  const currentStatus = quotation.status as QuotationStatus;

  if (newStatus === "draft") {
    // Allow revert to draft from any status
  } else {
    const allowed = VALID_TRANSITIONS[currentStatus] ?? [];
    if (!allowed.includes(newStatus)) {
      return NextResponse.json({
        error: `Cannot transition from '${currentStatus}' to '${newStatus}'. Allowed: ${allowed.join(", ") || "none"} (or 'draft')`,
      }, { status: 422 });
    }
  }

  const updatePayload: Record<string, unknown> = { status: newStatus };

  const tsField = TIMESTAMP_MAP[newStatus];
  if (tsField) {
    updatePayload[tsField] = new Date().toISOString();
  }

  const { data: updated, error } = await supabase
    .from("quotations")
    .update(updatePayload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(updated);
}
