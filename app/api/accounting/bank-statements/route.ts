import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const guard = await requireScope(req, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("bank_statements")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { bank_name, account_number, file_name, currency, transactions } = body;

  if (!file_name || !transactions || !Array.isArray(transactions) || transactions.length === 0) {
    return NextResponse.json({ error: "file_name and transactions array required" }, { status: 400 });
  }

  const dates = transactions
    .map((t: { transaction_date: string }) => t.transaction_date)
    .filter(Boolean)
    .sort();

  const { data: stmt, error: stmtErr } = await supabase
    .from("bank_statements")
    .insert({
      user_id: user.id,
      bank_name: bank_name || null,
      account_number: account_number || null,
      file_name,
      currency: currency || "MYR",
      period_from: dates[0] || null,
      period_to: dates[dates.length - 1] || null,
      total_transactions: transactions.length,
      unmatched_count: transactions.length,
      status: "pending_review",
    })
    .select()
    .single();

  if (stmtErr) return NextResponse.json({ error: stmtErr.message }, { status: 500 });

  const { data: existingPayments } = await supabase
    .from("payment_records")
    .select("id, amount, paid_at, reference, notes, direction")
    .eq("user_id", user.id);

  const { data: rules } = await supabase
    .from("reconciliation_rules")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true);

  const paymentMap = (existingPayments ?? []);
  const ruleList = (rules ?? []) as { pattern: string; account_id: string | null; contact_id: string | null; category: string | null }[];

  let matchedCount = 0;
  const txRows = transactions.map((t: { transaction_date: string; description: string; reference?: string; amount: number; balance?: number }) => {
    const absAmount = Math.abs(Number(t.amount));
    let match_status = "unmatched";
    let matched_payment_id: string | null = null;
    let confidence: number | null = null;
    let confirmed_account_id: string | null = null;
    let confirmed_contact_id: string | null = null;
    let confirmed_category: string | null = null;

    const exactMatch = paymentMap.find((p) => {
      const pAmt = Math.abs(Number(p.amount));
      const pDate = p.paid_at?.split("T")[0];
      return Math.abs(pAmt - absAmount) < 0.01 && pDate === t.transaction_date;
    });

    if (exactMatch) {
      match_status = "matched";
      matched_payment_id = exactMatch.id;
      confidence = 1.0;
      matchedCount++;
    } else {
      const fuzzy = paymentMap.find((p) => {
        const pAmt = Math.abs(Number(p.amount));
        return Math.abs(pAmt - absAmount) < 0.01 && (
          (p.reference && t.description?.toLowerCase().includes(p.reference.toLowerCase())) ||
          (p.notes && t.description?.toLowerCase().includes(p.notes.toLowerCase()))
        );
      });
      if (fuzzy) {
        match_status = "suggested";
        matched_payment_id = fuzzy.id;
        confidence = 0.7;
      }
    }

    if (match_status === "unmatched") {
      const rule = ruleList.find((r) => t.description?.toLowerCase().includes(r.pattern.toLowerCase()));
      if (rule) {
        match_status = "suggested";
        confidence = 0.6;
        confirmed_account_id = rule.account_id;
        confirmed_contact_id = rule.contact_id;
        confirmed_category = rule.category;
      }
    }

    return {
      user_id: user.id,
      statement_id: stmt.id,
      transaction_date: t.transaction_date,
      description: t.description,
      reference: t.reference || null,
      amount: Number(t.amount),
      balance: t.balance != null ? Number(t.balance) : null,
      match_status,
      matched_payment_id,
      confidence,
      confirmed_account_id,
      confirmed_contact_id,
      confirmed_category,
    };
  });

  const { error: txErr } = await supabase.from("bank_transactions").insert(txRows);
  if (txErr) return NextResponse.json({ error: txErr.message }, { status: 500 });

  await supabase
    .from("bank_statements")
    .update({
      matched_count: matchedCount,
      unmatched_count: transactions.length - matchedCount,
      status: matchedCount === transactions.length ? "completed" : "pending_review",
    })
    .eq("id", stmt.id);

  const { data: full } = await supabase
    .from("bank_statements")
    .select("*")
    .eq("id", stmt.id)
    .single();

  return NextResponse.json(full, { status: 201 });
}
