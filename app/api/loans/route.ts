import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  let query = supabase
    .from("loans")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { name, lender, principal_amount, start_date } = body;
  if (!name || !lender || !principal_amount || !start_date) {
    return NextResponse.json({ error: "name, lender, principal_amount, start_date required" }, { status: 400 });
  }

  const { count } = await supabase
    .from("loans")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const loanNumber = `LN-${String((count ?? 0) + 1).padStart(4, "0")}`;
  const principal = Number(principal_amount);
  const rate = Number(body.interest_rate ?? 0);
  const termMonths = Number(body.term_months ?? 12);

  let monthlyPayment = Number(body.monthly_payment ?? 0);
  if (monthlyPayment === 0 && rate > 0) {
    const monthlyRate = rate / 100 / 12;
    monthlyPayment = principal * monthlyRate * Math.pow(1 + monthlyRate, termMonths) /
      (Math.pow(1 + monthlyRate, termMonths) - 1);
    monthlyPayment = Math.round(monthlyPayment * 100) / 100;
  } else if (monthlyPayment === 0) {
    monthlyPayment = Math.round((principal / termMonths) * 100) / 100;
  }

  const startDt = new Date(start_date);
  const maturityDt = new Date(startDt);
  maturityDt.setMonth(maturityDt.getMonth() + termMonths);

  const { data, error } = await supabase
    .from("loans")
    .insert({
      user_id: user.id,
      loan_number: loanNumber,
      name,
      lender,
      loan_type: body.loan_type || "bank_loan",
      principal_amount: principal,
      interest_rate: rate,
      currency: body.currency || "MYR",
      term_months: termMonths,
      monthly_payment: monthlyPayment,
      start_date,
      maturity_date: body.maturity_date || maturityDt.toISOString().slice(0, 10),
      outstanding_balance: principal,
      payment_day: body.payment_day || 1,
      account_code: body.account_code || null,
      notes: body.notes || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
