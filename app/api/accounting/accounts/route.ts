import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

const DEFAULT_ACCOUNTS = [
  { code: "1000", name: "Cash & Bank", type: "asset", sub_type: "current_asset" },
  { code: "1100", name: "Accounts Receivable", type: "asset", sub_type: "current_asset" },
  { code: "1200", name: "Inventory", type: "asset", sub_type: "current_asset" },
  { code: "1500", name: "Fixed Assets", type: "asset", sub_type: "fixed_asset" },
  { code: "2000", name: "Accounts Payable", type: "liability", sub_type: "current_liability" },
  { code: "2100", name: "Accrued Liabilities", type: "liability", sub_type: "current_liability" },
  { code: "2500", name: "Long-term Debt", type: "liability", sub_type: "long_term_liability" },
  { code: "3000", name: "Owner Equity", type: "equity", sub_type: "equity" },
  { code: "3100", name: "Retained Earnings", type: "equity", sub_type: "equity" },
  { code: "4000", name: "Sales Revenue", type: "revenue", sub_type: "operating_revenue" },
  { code: "4100", name: "Service Revenue", type: "revenue", sub_type: "operating_revenue" },
  { code: "5000", name: "Cost of Goods Sold", type: "expense", sub_type: "cogs" },
  { code: "6000", name: "Salaries & Wages", type: "expense", sub_type: "operating_expense" },
  { code: "6100", name: "Rent & Utilities", type: "expense", sub_type: "operating_expense" },
  { code: "6200", name: "Marketing & Advertising", type: "expense", sub_type: "operating_expense" },
  { code: "6300", name: "General & Administrative", type: "expense", sub_type: "operating_expense" },
  { code: "6900", name: "Other Expenses", type: "expense", sub_type: "operating_expense" },
  { code: "7000", name: "Tax Expense", type: "expense", sub_type: "tax" },
];

export async function GET(req: NextRequest) {
  const guard = await requireScope(req, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("accounts")
    .select("*")
    .eq("user_id", user.id)
    .order("code");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Auto-seed default accounts on first access
  if (!data || data.length === 0) {
    const { data: seeded, error: seedErr } = await supabase
      .from("accounts")
      .insert(DEFAULT_ACCOUNTS.map((a) => ({ ...a, user_id: user.id })))
      .select()
      .order("code");
    if (seedErr) return NextResponse.json({ error: seedErr.message }, { status: 500 });
    return NextResponse.json(seeded ?? []);
  }

  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { code, name, type, sub_type, description, parent_id } = body;

  if (!code || !name || !type) {
    return NextResponse.json({ error: "code, name, type required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("accounts")
    .insert({ code, name, type, sub_type, description, parent_id: parent_id || null, user_id: user.id })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
