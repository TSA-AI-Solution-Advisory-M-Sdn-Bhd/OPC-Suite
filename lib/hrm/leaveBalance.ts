import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClient } from "@/lib/supabase/admin";

const BALANCE_USED_FIELD: Record<string, string> = {
  annual: "annual_used",
  sick: "sick_used",
  unpaid: "unpaid_used",
  maternity: "other_used",
  paternity: "other_used",
  emergency: "other_used",
};

interface DeductInput {
  user_id: string;
  employee_id: string;
  leave_type: string;
  days: number;
  start_date: string | null;
}

/**
 * Increments the relevant `_used` counter on `leave_balances` for a freshly
 * approved leave entry. Idempotency is the caller's responsibility — we used
 * to gate this on a status transition (pending → approved) but OPC users
 * record leave straight as `approved`, so the gate fired never. Today the
 * caller invokes this exactly once at insert time.
 *
 * Returns silently on any failure: leave entries are the source of truth,
 * the balance counter is just a UI convenience and can be recomputed.
 */
export async function deductLeaveBalance(
  _supabase: SupabaseClient,
  input: DeductInput,
): Promise<void> {
  if (!input.employee_id || !input.days || input.days <= 0) return;

  const usedField = BALANCE_USED_FIELD[input.leave_type] ?? "other_used";
  const year = new Date(input.start_date ?? new Date()).getFullYear();
  const admin = getAdminClient();

  const { data: balance } = await admin
    .from("leave_balances")
    .select("id, annual_used, sick_used, unpaid_used, other_used")
    .eq("employee_id", input.employee_id)
    .eq("year", year)
    .maybeSingle();

  if (balance) {
    const row = balance as unknown as Record<string, number | string>;
    const currentUsed = Number(row[usedField] ?? 0);
    await admin
      .from("leave_balances")
      .update({ [usedField]: currentUsed + Number(input.days) })
      .eq("id", balance.id);
  } else {
    await admin.from("leave_balances").insert({
      user_id: input.user_id,
      employee_id: input.employee_id,
      year,
      [usedField]: Number(input.days),
    });
  }
}
