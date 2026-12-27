import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const type = req.nextUrl.searchParams.get("type") ?? "contacts";

  const tableMap: Record<string, string> = {
    contacts: "contacts",
    leads: "leads",
    deals: "deals",
    activities: "activities",
    notes: "notes",
    products: "products",
    sales_orders: "sales_orders",
    purchases: "purchase_orders",
    suppliers: "suppliers",
    inventory: "inventory_items",
    quotations: "quotations",
    accounting_payments: "payment_records",
    journal_entries: "journal_entries",
    tax_invoices: "tax_invoices",
    claims: "claims",
    documents: "documents",
    service_jobs: "service_jobs",
    projects: "projects",
    tracking: "shipment_trackings",
    employees: "employees",
    leave_requests: "leave_requests",
    payroll_runs: "payroll_runs",
    claim_lines: "claim_lines",
    claim_settlements: "claim_settlements",
  };

  const table = tableMap[type];
  if (!table) return NextResponse.json({ error: "Unknown type" }, { status: 400 });

  // Dynamic table selection: the union of all tables is too large for TS to
  // resolve, so we deliberately erase the builder type with a double cast.
  const builder = supabase.from(table as never) as unknown as {
    select: (cols: string) => {
      eq: (col: string, val: string) => Promise<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
    };
  };
  const { data, error } = await builder.select("*").eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (!data || data.length === 0) {
    return new NextResponse("No data", { status: 204 });
  }

  const headers = Object.keys(data[0]);
  const rows = data.map((row) =>
    headers
      .map((h) => {
        const val = (row as Record<string, unknown>)[h];
        if (val === null || val === undefined) return "";
        const str = String(val);
        return str.includes(",") || str.includes('"') || str.includes("\n")
          ? `"${str.replace(/"/g, '""')}"`
          : str;
      })
      .join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${type}_export.csv"`,
    },
  });
}
