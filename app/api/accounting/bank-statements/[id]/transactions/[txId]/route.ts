import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; txId: string }> }) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { txId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const ALLOWED = [
    "match_status", "matched_payment_id", "matched_journal_id",
    "confirmed_account_id", "confirmed_contact_id", "confirmed_category",
    "user_notes", "confidence",
  ];
  const payload: Record<string, unknown> = {};
  for (const k of ALLOWED) {
    if (k in body) payload[k] = body[k];
  }

  const { data, error } = await supabase
    .from("bank_transactions")
    .update(payload as never)
    .eq("id", txId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (payload.match_status === "confirmed" || payload.match_status === "ignored") {
    const tx = data;
    const stmtId = tx.statement_id;

    const { data: allTxns } = await supabase
      .from("bank_transactions")
      .select("match_status")
      .eq("statement_id", stmtId);

    if (allTxns) {
      const matched = allTxns.filter((t: { match_status: string | null }) => ["matched", "confirmed", "ignored"].includes(t.match_status ?? "")).length;
      const unmatched = allTxns.length - matched;
      await supabase.from("bank_statements").update({
        matched_count: matched,
        unmatched_count: unmatched,
        status: unmatched === 0 ? "completed" : "pending_review",
      } as never).eq("id", stmtId);
    }
  }

  return NextResponse.json(data);
}
