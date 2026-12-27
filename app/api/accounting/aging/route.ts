import { NextRequest, NextResponse } from "next/server";
import { differenceInDays } from "date-fns";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import { orderOutstanding } from "@/lib/accounting/payments";

type AgingBucket = { current: number; d30: number; d60: number; d90: number; over90: number; total: number };

function bucket(days: number, amount: number, acc: AgingBucket) {
  if (days <= 0) acc.current += amount;
  else if (days <= 30) acc.d30 += amount;
  else if (days <= 60) acc.d60 += amount;
  else if (days <= 90) acc.d90 += amount;
  else acc.over90 += amount;
  acc.total += amount;
}

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  // Accept the accounting shorthand ("ar"/"ap") and the spelled-out forms
  // ("receivable"/"payable"). Previously anything that wasn't exactly "ar"
  // fell through to the AP branch, so `type=receivable` silently returned
  // payables.
  const rawType = (searchParams.get("type") ?? "ar").trim().toLowerCase();
  const AR_ALIASES = ["ar", "receivable", "receivables", "accounts_receivable"];
  const AP_ALIASES = ["ap", "payable", "payables", "accounts_payable"];

  let type: "ar" | "ap";
  if (AR_ALIASES.includes(rawType)) type = "ar";
  else if (AP_ALIASES.includes(rawType)) type = "ap";
  else {
    return NextResponse.json(
      { error: `Unknown aging type "${rawType}". Use "receivable" (AR) or "payable" (AP).` },
      { status: 400 }
    );
  }

  const today = new Date();

  if (type === "ar") {
    // AR: open sales orders not yet delivered
    const { data: openSOs } = await supabase
      .from("sales_orders")
      .select("id, so_number, total, freight_charges, amount_paid, order_date, contacts(name, email)")
      .eq("user_id", user.id)
      .in("status", ["confirmed", "processing", "shipped"]);

    const totals: AgingBucket = { current: 0, d30: 0, d60: 0, d90: 0, over90: 0, total: 0 };
    const rows = (openSOs ?? []).filter((so) => orderOutstanding(so) > 0).map((so) => {
      const days = differenceInDays(today, new Date(so.order_date ?? today));
      const amount = orderOutstanding(so);
      bucket(days, amount, totals);
      return {
        id: so.id,
        reference: so.so_number,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        party: (so.contacts as any)?.name ?? "—",
        order_date: so.order_date,
        amount,
        days_outstanding: days,
        bucket: days <= 0 ? "current" : days <= 30 ? "0-30" : days <= 60 ? "31-60" : days <= 90 ? "61-90" : "90+",
      };
    });

    return NextResponse.json({ type: "ar", rows, totals });
  } else {
    // AP: open purchase orders
    const { data: openPOs } = await supabase
      .from("purchase_orders")
      .select("id, po_number, total, freight_charges, amount_paid, order_date, suppliers(name)")
      .eq("user_id", user.id)
      .in("status", ["sent", "confirmed", "partially_received"]);

    const totals: AgingBucket = { current: 0, d30: 0, d60: 0, d90: 0, over90: 0, total: 0 };
    const rows = (openPOs ?? []).filter((po) => orderOutstanding(po) > 0).map((po) => {
      const days = differenceInDays(today, new Date(po.order_date ?? today));
      const amount = orderOutstanding(po);
      bucket(days, amount, totals);
      return {
        id: po.id,
        reference: po.po_number,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        party: (po.suppliers as any)?.name ?? "—",
        order_date: po.order_date,
        amount,
        days_outstanding: days,
        bucket: days <= 0 ? "current" : days <= 30 ? "0-30" : days <= 60 ? "31-60" : days <= 90 ? "61-90" : "90+",
      };
    });

    return NextResponse.json({ type: "ap", rows, totals });
  }
}
