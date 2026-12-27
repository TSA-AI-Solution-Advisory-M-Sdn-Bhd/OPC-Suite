import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { toPaymentMethod } from "@/lib/accounting/payments";

function addFrequency(dateStr: string, frequency: string): string {
  const d = new Date(dateStr);
  switch (frequency) {
    case "weekly":
      d.setDate(d.getDate() + 7);
      break;
    case "biweekly":
      d.setDate(d.getDate() + 14);
      break;
    case "monthly":
      d.setMonth(d.getMonth() + 1);
      break;
    case "quarterly":
      d.setMonth(d.getMonth() + 3);
      break;
    case "semi_annually":
      d.setMonth(d.getMonth() + 6);
      break;
    case "annually":
      d.setFullYear(d.getFullYear() + 1);
      break;
    default:
      d.setMonth(d.getMonth() + 1);
  }
  return d.toISOString().slice(0, 10);
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const adminDb = getAdminClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const today = new Date().toISOString().slice(0, 10);

  const { data: dueItems } = await supabase
    .from("recurring_expenses")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .lte("next_due_date", today);

  if (!dueItems || dueItems.length === 0) {
    return NextResponse.json({ processed: 0, message: "No due items" });
  }

  let processed = 0;
  const failed: string[] = [];

  for (const item of dueItems) {
    if (item.end_date && item.end_date < today) {
      await adminDb
        .from("recurring_expenses")
        .update({ is_active: false })
        .eq("id", item.id);
      continue;
    }

    if (item.auto_create_payment) {
      const { error: paymentErr } = await adminDb.from("payment_records").insert({
        user_id: user.id,
        direction: "outbound",
        source_type: "recurring_expense",
        source_id: item.id,
        supplier_id: item.supplier_id || null,
        project_id: item.project_id || null,
        amount: item.amount,
        currency: item.currency || "MYR",
        method: toPaymentMethod(item.payment_method, "bank_transfer"),
        paid_at: today,
        reference: `RE-${item.name}`,
        notes: `Auto-generated from recurring expense: ${item.name}`,
      });
      if (paymentErr) {
        // Keep the due date so the next run tries again.
        console.error(`[recurring-expenses] payment failed for ${item.id}:`, paymentErr.message);
        failed.push(item.name);
        continue;
      }
    }

    if (item.auto_create_claim) {
      const dateStr = today.replace(/-/g, "");
      const rand = Math.floor(Math.random() * 90000) + 10000;
      await adminDb.from("claims").insert({
        user_id: user.id,
        claim_number: `EXP-${dateStr}-${rand}`,
        claim_type: "employee",
        status: "draft",
        title: `Recurring: ${item.name}`,
        amount_claimed: item.amount,
        currency: item.currency || "MYR",
        expense_category: item.category || "subscription",
        expense_date: today,
        project_id: item.project_id || null,
        claim_reason: "other",
        internal_notes: `Auto-created from recurring expense: ${item.name}`,
      });
    }

    const nextDue = addFrequency(item.next_due_date ?? today, item.frequency);
    await adminDb
      .from("recurring_expenses")
      .update({
        next_due_date: nextDue,
        last_processed_date: today,
      })
      .eq("id", item.id);

    processed++;
  }

  return NextResponse.json({
    processed,
    failed,
    message:
      `${processed} recurring expense(s) processed` +
      (failed.length ? `. Not recorded: ${failed.join(", ")}` : ""),
  });
}
