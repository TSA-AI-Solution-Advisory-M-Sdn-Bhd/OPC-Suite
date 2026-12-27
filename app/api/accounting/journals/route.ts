import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? 50);

  const { data, error } = await supabase
    .from("journal_entries")
    .select("*, journal_entry_lines(*, accounts(code, name, type))")
    .eq("user_id", user.id)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  type JournalLineInput = {
    account_id: string;
    description?: string;
    debit?: number;
    credit?: number;
    contact_id?: string;
    project_id?: string;
  };
  type JournalBody = {
    entry_number?: string;
    entry_date?: string;
    description?: string;
    lines?: JournalLineInput[];
    source_type?: string;
    source_id?: string;
    notes?: string;
  };

  let body: JournalBody;
  try { body = (await request.json()) as JournalBody; } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }
  const { entry_number, entry_date, description, lines, source_type, source_id, notes } = body;

  if (!entry_number || !description || !lines || lines.length < 2) {
    return NextResponse.json({ error: "entry_number, description, and at least 2 lines required" }, { status: 400 });
  }

  const totalDebit = lines.reduce((s: number, l) => s + Number(l.debit ?? 0), 0);
  const totalCredit = lines.reduce((s: number, l) => s + Number(l.credit ?? 0), 0);

  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    return NextResponse.json({ error: "Journal entry must be balanced (debits = credits)" }, { status: 400 });
  }

  const { data: entry, error: entryErr } = await supabase
    .from("journal_entries")
    .insert({
      user_id: user.id,
      entry_number,
      entry_date: entry_date ?? new Date().toISOString().split("T")[0],
      description,
      source_type: source_type || null,
      source_id: source_id || null,
      total_debit: totalDebit,
      total_credit: totalCredit,
      notes: notes || null,
      status: "posted",
    } as never)
    .select()
    .single();

  if (entryErr) return NextResponse.json({ error: entryErr.message }, { status: 500 });

  const { error: linesErr } = await supabase
    .from("journal_entry_lines")
    .insert(
      lines.map((l) => ({
        journal_entry_id: (entry as { id: string }).id,
        user_id: user.id,
        account_id: l.account_id,
        description: l.description || null,
        debit: Number(l.debit ?? 0),
        credit: Number(l.credit ?? 0),
        contact_id: l.contact_id || null,
        project_id: l.project_id || null,
      })) as never
    );

  if (linesErr) return NextResponse.json({ error: linesErr.message }, { status: 500 });

  const { data: full } = await supabase
    .from("journal_entries")
    .select("*, journal_entry_lines(*, accounts(code, name))")
    .eq("id", (entry as { id: string }).id)
    .single();

  return NextResponse.json(full, { status: 201 });
}
