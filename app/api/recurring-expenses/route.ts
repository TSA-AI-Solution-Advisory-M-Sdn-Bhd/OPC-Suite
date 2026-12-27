import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const active = searchParams.get("active");
  const category = searchParams.get("category");

  let query = supabase
    .from("recurring_expenses")
    .select("*, suppliers(id, name)")
    .eq("user_id", user.id)
    .order("next_due_date", { ascending: true });

  if (active === "true") query = query.eq("is_active", true);
  if (active === "false") query = query.eq("is_active", false);
  if (category) query = query.eq("category", category);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { name, amount, frequency, category, start_date } = body;
  if (!name || !amount || !start_date) {
    return NextResponse.json({ error: "name, amount, start_date required" }, { status: 400 });
  }

  const nextDue = body.next_due_date || start_date;

  const { data, error } = await supabase
    .from("recurring_expenses")
    .insert({
      user_id: user.id,
      name,
      description: body.description || null,
      amount: Number(amount),
      currency: body.currency || "MYR",
      frequency: frequency || "monthly",
      category: category || "subscription",
      supplier_id: body.supplier_id || null,
      project_id: body.project_id || null,
      account_code: body.account_code || null,
      payment_method: body.payment_method || "bank_transfer",
      start_date,
      end_date: body.end_date || null,
      next_due_date: nextDue,
      auto_create_payment: body.auto_create_payment ?? true,
      auto_create_claim: body.auto_create_claim ?? false,
      notes: body.notes || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
