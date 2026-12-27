import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: loan } = await supabase
    .from("loans")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!loan) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (loan.status !== "active") {
    return NextResponse.json({ error: "Loan is not active" }, { status: 400 });
  }

  const body = await request.json();
  const amount = Number(body.amount ?? loan.monthly_payment);
  const balance = Number(loan.outstanding_balance);
  const rate = Number(loan.interest_rate);

  const interestPortion = Math.round(balance * (rate / 100 / 12) * 100) / 100;
  const principalPortion = Math.round(Math.min(amount - interestPortion, balance) * 100) / 100;
  const newBalance = Math.round(Math.max(0, balance - principalPortion) * 100) / 100;

  const { data: payment, error: payErr } = await supabase
    .from("loan_payments")
    .insert({
      loan_id: id,
      user_id: user.id,
      payment_date: body.payment_date || new Date().toISOString().slice(0, 10),
      amount,
      principal_portion: principalPortion,
      interest_portion: interestPortion,
      remaining_balance: newBalance,
      notes: body.notes || null,
    })
    .select()
    .single();

  if (payErr) return NextResponse.json({ error: payErr.message }, { status: 500 });

  const updates: Record<string, unknown> = {
    outstanding_balance: newBalance,
    total_interest_paid: Number(loan.total_interest_paid) + interestPortion,
    updated_at: new Date().toISOString(),
  };
  if (newBalance <= 0) updates.status = "paid_off";

  await supabase.from("loans").update(updates).eq("id", id);

  return NextResponse.json(payment, { status: 201 });
}
