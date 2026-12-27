import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { requireScope } from "@/lib/auth/requireScope";
import { getFxSnapshot } from "@/lib/fx/snapshot";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 * Lazy expiry sweep: any sent/draft quotation whose `valid_until` is in the
 * past gets bumped to status=expired before we return the list.
 *
 * Runs on every GET, so users see consistent status without a cron job.
 * Gated by `automation_settings.auto_expire_quotation` (default ON).
 */
async function expireOverdueQuotations(userId: string): Promise<void> {
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("automation_settings")
    .eq("id", userId)
    .maybeSingle();
  const autoExpire =
    (profile?.automation_settings as Record<string, unknown> | null | undefined)
      ?.auto_expire_quotation !== false;
  if (!autoExpire) return;

  const today = new Date().toISOString().slice(0, 10);
  const admin = getAdminClient();
  await admin
    .from("quotations")
    .update({ status: "expired" })
    .eq("user_id", userId)
    .in("status", ["draft", "sent"])
    .not("valid_until", "is", null)
    .lt("valid_until", today);
}

function generateQuotationNumber(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `QT-${date}-${rand}`;
}

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "quotations.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  // Lazy-expire stale quotations before the query so the response is consistent.
  await expireOverdueQuotations(user.id);

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const search = searchParams.get("search");
  const projectId = searchParams.get("project_id");
  const serviceJobId = searchParams.get("service_job_id");

  let query = supabase
    .from("quotations")
    .select("*, projects(id, project_number, title), service_jobs(id, title)", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);
  if (search) {
    query = query.or(
      `quotation_number.ilike.%${search}%,title.ilike.%${search}%,contact_name.ilike.%${search}%`
    );
  }
  if (projectId) query = query.eq("project_id", projectId);
  if (serviceJobId) query = query.eq("service_job_id", serviceJobId);

  const { data, count, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data, count });
}

/**
 * Columns a client may set on a quotation. Anything else is rejected with a
 * readable message rather than being spread into the insert, where PostgREST
 * answers with a raw "Could not find the 'x' column".
 *
 * `subtotal`, `tax_amount` and `total` are absent on purpose: they are derived
 * from the line items below, so accepting them would let the header drift away
 * from the lines.
 */
const QUOTATION_WRITABLE_FIELDS = new Set([
  "title", "contact_id", "contact_name", "contact_email", "contact_phone",
  "contact_company", "valid_until", "currency", "discount_type", "discount_value",
  "tax_rate", "notes", "terms", "template", "header_html", "footer_html",
  "project_id", "service_job_id",
]);

interface QuotationItemInput {
  description?: string;
  quantity?: number;
  qty?: number;
  unit_price?: number;
  discount?: number;
  tax_rate?: number;
  product_id?: string | null;
  sort_order?: number;
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "quotations.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { items, ...rawQuotationData } = body;

  const unknown = Object.keys(rawQuotationData).filter(
    (k) => !QUOTATION_WRITABLE_FIELDS.has(k)
  );
  if (unknown.length > 0) {
    return NextResponse.json(
      {
        error: `Unknown or read-only fields: ${unknown.join(", ")}. Totals are derived from the line items — pass tax_rate (a percentage), not tax.`,
      },
      { status: 400 }
    );
  }

  const quotationData: Record<string, unknown> = {};
  for (const key of Object.keys(rawQuotationData)) {
    if (rawQuotationData[key] !== undefined) quotationData[key] = rawQuotationData[key];
  }

  // `title` is NOT NULL and has no sensible default. Fail with a readable
  // message instead of a null-constraint violation from PostgREST.
  if (typeof quotationData.title !== "string" || !quotationData.title.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  // `quantity` is the column name; API callers commonly send `qty`.
  const processedItems = (Array.isArray(items) ? items : []).map(
    (item: QuotationItemInput, idx: number) => {
      const quantity = Number(item.quantity ?? item.qty ?? 1);
      const unitPrice = Number(item.unit_price ?? 0);
      const discount = Number(item.discount ?? 0);
      return {
        description: String(item.description ?? ""),
        quantity,
        unit_price: unitPrice,
        discount,
        tax_rate: Number(item.tax_rate ?? 0),
        product_id: item.product_id ?? null,
        subtotal: quantity * unitPrice - discount,
        sort_order: item.sort_order ?? idx,
      };
    }
  );

  const subtotal = processedItems.reduce(
    (sum: number, item: { subtotal: number }) => sum + item.subtotal,
    0
  );

  const discountValue = Number(quotationData.discount_value ?? 0);
  const discountAmount =
    quotationData.discount_type === "percentage"
      ? subtotal * (discountValue / 100)
      : discountValue;

  const taxableAmount = subtotal - discountAmount;
  const taxRate = Number(quotationData.tax_rate ?? 0);
  const taxAmount = taxableAmount * (taxRate / 100);
  const total = taxableAmount + taxAmount;

  // Snapshot FX so year-end reports don't shift when rates move
  const fx = await getFxSnapshot(
    user.id,
    quotationData.currency as string | undefined,
    total
  );

  const quotationRow = {
    ...quotationData,
    title: quotationData.title as string,
    user_id: user.id,
    quotation_number: generateQuotationNumber(),
    status: "draft",
    subtotal,
    tax_amount: taxAmount,
    total,
    ...fx,
  };

  const { data: quotation, error: qError } = await supabase
    .from("quotations")
    .insert(quotationRow)
    .select()
    .single();

  if (qError) return NextResponse.json({ error: qError.message }, { status: 500 });

  if (processedItems.length > 0) {
    const { error: itemsError } = await supabase.from("quotation_items").insert(
      processedItems.map((item) => ({ ...item, quotation_id: quotation.id }))
    );
    if (itemsError) return NextResponse.json({ error: itemsError.message }, { status: 500 });
  }

  const { data: full } = await supabase
    .from("quotations")
    .select("*, quotation_items(*)")
    .eq("id", quotation.id)
    .single();

  return NextResponse.json(full, { status: 201 });
}
