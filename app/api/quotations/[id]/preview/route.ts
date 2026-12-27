import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

function esc(s: string | null | undefined): string {
  if (!s) return "";
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function nl2br(s: string | null | undefined): string {
  if (!s) return "";
  return esc(s).replace(/\n/g, "<br/>");
}

function fmtNum(n: number) {
  return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireScope(request, "quotations.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: quotation } = await supabase
    .from("quotations")
    .select("*, quotation_items(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!quotation) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("company_name, company_address, company_phone, company_email, company_logo_url, quotation_settings")
    .eq("id", user.id)
    .single();

  const qs = (profile?.quotation_settings as Record<string, unknown>) ?? {};
  const companyName = esc((qs.company_name as string) || profile?.company_name || "Your Company");
  const companyAddress = nl2br((qs.company_address as string) || profile?.company_address || "");
  const companyPhone = esc((qs.company_phone as string) || profile?.company_phone || "");
  const companyEmail = esc((qs.company_email as string) || profile?.company_email || "");
  const companyLogo = esc((qs.company_logo_url as string) || profile?.company_logo_url || "");
  const companyWebsite = esc((qs.company_website as string) || "");

  const items = ((quotation.quotation_items ?? []) as Record<string, unknown>[]).sort(
    (a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)
  );
  const cur = quotation.currency || "MYR";
  const template = quotation.template || "default";

  const itemRows = items.map((item, idx) => {
    const qty = Number(item.quantity ?? 0);
    const price = Number(item.unit_price ?? 0);
    const disc = Number(item.discount ?? 0);
    const sub = Number(item.subtotal ?? qty * price * (1 - disc / 100));
    return `<tr>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;color:#64748b;">${idx + 1}</td>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${esc(item.description as string)}</td>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${qty}</td>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${cur} ${fmtNum(price)}</td>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${disc > 0 ? `${disc}%` : "—"}</td>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">${cur} ${fmtNum(sub)}</td>
    </tr>`;
  }).join("\n");

  const summaryRows: string[] = [];
  summaryRows.push(`<tr><td style="padding:6px 12px;color:#64748b;">Subtotal</td><td style="padding:6px 12px;text-align:right;">${cur} ${fmtNum(quotation.subtotal)}</td></tr>`);
  if (Number(quotation.discount_value) > 0) {
    const discLabel = quotation.discount_type === "percentage" ? `Discount (${quotation.discount_value}%)` : "Discount";
    const discAmt = quotation.discount_type === "percentage"
      ? Number(quotation.subtotal) * Number(quotation.discount_value) / 100
      : Number(quotation.discount_value);
    summaryRows.push(`<tr><td style="padding:6px 12px;color:#dc2626;">— ${esc(discLabel)}</td><td style="padding:6px 12px;text-align:right;color:#dc2626;">-${cur} ${fmtNum(discAmt)}</td></tr>`);
  }
  if (Number(quotation.tax_rate) > 0) {
    summaryRows.push(`<tr><td style="padding:6px 12px;color:#64748b;">Tax (${quotation.tax_rate}%)</td><td style="padding:6px 12px;text-align:right;">${cur} ${fmtNum(quotation.tax_amount ?? 0)}</td></tr>`);
  }

  // FX disclosure block — only shown when the document currency differs
  // from the user's base (home) currency. Required by some tax authorities
  // for cross-border invoices; useful for everyone for transparency.
  let fxSnapshotRow = "";
  if (
    quotation.base_currency &&
    quotation.base_currency !== cur &&
    quotation.fx_rate_to_base &&
    quotation.fx_rate_to_base > 0
  ) {
    const rate = Number(quotation.fx_rate_to_base);
    const baseTotal = quotation.base_currency_total ?? Number(quotation.total) * rate;
    fxSnapshotRow = `
      <tr>
        <td colspan="2" style="padding:10px 12px;border-top:1px dashed #cbd5e1;font-size:11px;color:#64748b;line-height:1.5;">
          <strong style="color:#475569;">FX reference:</strong> 1 ${cur} = ${rate.toLocaleString(undefined, { maximumFractionDigits: 6 })} ${esc(quotation.base_currency)}
          &nbsp;·&nbsp; Equivalent total: ${esc(quotation.base_currency)} ${fmtNum(Number(baseTotal))}
          <br/><span style="font-size:10px;color:#94a3b8;">Rate captured on issue date; for reference only.</span>
        </td>
      </tr>`;
  }

  const validUntil = quotation.valid_until
    ? new Date(quotation.valid_until + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : null;
  const createdDate = quotation.created_at
    ? new Date(quotation.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "";

  const styles = getTemplateStyles(template);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>${esc(quotation.quotation_number)} — ${esc(quotation.title)}</title>
<style>
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: ${styles.fontFamily}; color: #1e293b; background: #f8fafc; }
  .page { max-width: 800px; margin: 20px auto; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border-radius: 8px; overflow: hidden; }
  @media print { body { background: #fff; } .page { box-shadow: none; margin: 0; border-radius: 0; } .no-print { display: none; } }
</style>
</head>
<body>
<div class="no-print" style="text-align:center;padding:12px;background:#1e293b;">
  <button onclick="window.print()" style="background:#4f46e5;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:14px;">Print / Save as PDF</button>
</div>
<div class="page">
  <!-- Header -->
  <div style="${styles.headerStyle}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:16px;">
      <div>
        ${companyLogo ? `<img src="${companyLogo}" alt="Logo" style="max-height:48px;margin-bottom:8px;"/>` : ""}
        <h2 style="font-size:18px;font-weight:700;${styles.headerTextColor}">${companyName}</h2>
        <p style="font-size:12px;${styles.headerSubColor};margin-top:4px;">${companyAddress}</p>
        ${companyPhone ? `<p style="font-size:12px;${styles.headerSubColor}">Tel: ${companyPhone}</p>` : ""}
        ${companyEmail ? `<p style="font-size:12px;${styles.headerSubColor}">Email: ${companyEmail}</p>` : ""}
        ${companyWebsite ? `<p style="font-size:12px;${styles.headerSubColor}">${companyWebsite}</p>` : ""}
      </div>
      <div style="text-align:right;">
        <h1 style="font-size:24px;font-weight:700;${styles.titleColor};letter-spacing:1px;">QUOTATION</h1>
        <p style="font-size:13px;${styles.headerSubColor};margin-top:4px;"><strong>${esc(quotation.quotation_number)}</strong></p>
        <p style="font-size:12px;${styles.headerSubColor};margin-top:2px;">Date: ${createdDate}</p>
        ${validUntil ? `<p style="font-size:12px;${styles.headerSubColor};">Valid Until: ${validUntil}</p>` : ""}
      </div>
    </div>
  </div>

  <!-- Client -->
  <div style="padding:20px 32px;">
    <h3 style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#94a3b8;margin-bottom:8px;">Bill To</h3>
    <p style="font-size:14px;font-weight:600;color:#1e293b;">${esc(quotation.contact_name)}</p>
    ${quotation.contact_company ? `<p style="font-size:13px;color:#64748b;">${esc(quotation.contact_company)}</p>` : ""}
    ${quotation.contact_email ? `<p style="font-size:13px;color:#64748b;">${esc(quotation.contact_email)}</p>` : ""}
    ${quotation.contact_phone ? `<p style="font-size:13px;color:#64748b;">${esc(quotation.contact_phone)}</p>` : ""}
  </div>

  ${quotation.title ? `<div style="padding:0 32px 16px;"><h2 style="font-size:16px;font-weight:600;color:#334155;">${esc(quotation.title)}</h2></div>` : ""}

  <!-- Items Table -->
  <div style="padding:0 32px;">
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead>
        <tr style="${styles.tableHeaderStyle}">
          <th style="padding:10px 8px;text-align:center;width:40px;">#</th>
          <th style="padding:10px 8px;text-align:left;">Description</th>
          <th style="padding:10px 8px;text-align:center;width:60px;">Qty</th>
          <th style="padding:10px 8px;text-align:right;width:100px;">Unit Price</th>
          <th style="padding:10px 8px;text-align:center;width:60px;">Disc</th>
          <th style="padding:10px 8px;text-align:right;width:110px;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows || `<tr><td colspan="6" style="padding:20px;text-align:center;color:#94a3b8;">No items</td></tr>`}
      </tbody>
    </table>
  </div>

  <!-- Summary -->
  <div style="padding:16px 32px;display:flex;justify-content:flex-end;">
    <table style="min-width:260px;font-size:13px;">
      ${summaryRows.join("\n")}
      <tr style="border-top:2px solid ${styles.accentColor};">
        <td style="padding:10px 12px;font-weight:700;font-size:15px;">Total</td>
        <td style="padding:10px 12px;text-align:right;font-weight:700;font-size:15px;color:${styles.accentColor};">${cur} ${fmtNum(quotation.total)}</td>
      </tr>
      ${fxSnapshotRow}
    </table>
  </div>

  <!-- Notes & Terms -->
  ${quotation.notes ? `
  <div style="padding:16px 32px;">
    <h3 style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#94a3b8;margin-bottom:6px;">Notes</h3>
    <p style="font-size:13px;color:#475569;white-space:pre-wrap;">${esc(quotation.notes)}</p>
  </div>` : ""}

  ${quotation.terms ? `
  <div style="padding:16px 32px;">
    <h3 style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#94a3b8;margin-bottom:6px;">Terms & Conditions</h3>
    <p style="font-size:13px;color:#475569;white-space:pre-wrap;">${esc(quotation.terms)}</p>
  </div>` : ""}

  <!-- Footer -->
  <div style="padding:20px 32px;${styles.footerStyle};margin-top:16px;">
    <p style="text-align:center;font-size:11px;color:#94a3b8;">
      ${companyName} ${companyWebsite ? ` · ${companyWebsite}` : ""} ${companyEmail ? ` · ${companyEmail}` : ""}
    </p>
  </div>
</div>
</body>
</html>`;

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function getTemplateStyles(template: string) {
  switch (template) {
    case "professional":
      return {
        fontFamily: "'Georgia', 'Times New Roman', serif",
        headerStyle: "background:#0f172a;padding:28px 32px;",
        headerTextColor: "color:#f8fafc;",
        headerSubColor: "color:#94a3b8;",
        titleColor: "color:#e2e8f0;",
        accentColor: "#0f172a",
        tableHeaderStyle: "background:#f1f5f9;border-bottom:2px solid #0f172a;font-weight:600;color:#0f172a;",
        footerStyle: "background:#f8fafc;border-top:2px solid #0f172a;",
      };
    case "minimal":
      return {
        fontFamily: "'Helvetica Neue', 'Arial', sans-serif",
        headerStyle: "padding:40px 32px 24px;border-bottom:1px solid #e2e8f0;",
        headerTextColor: "color:#1e293b;",
        headerSubColor: "color:#94a3b8;",
        titleColor: "color:#64748b;",
        accentColor: "#475569",
        tableHeaderStyle: "border-bottom:1px solid #cbd5e1;font-weight:500;color:#64748b;text-transform:uppercase;font-size:11px;letter-spacing:0.5px;",
        footerStyle: "border-top:1px solid #e2e8f0;",
      };
    default:
      return {
        fontFamily: "'Segoe UI', 'Roboto', 'Arial', sans-serif",
        headerStyle: "background:#4f46e5;padding:28px 32px;",
        headerTextColor: "color:#ffffff;",
        headerSubColor: "color:#c7d2fe;",
        titleColor: "color:#e0e7ff;",
        accentColor: "#4f46e5",
        tableHeaderStyle: "background:#eef2ff;border-bottom:2px solid #4f46e5;font-weight:600;color:#3730a3;",
        footerStyle: "background:#eef2ff;border-top:2px solid #4f46e5;",
      };
  }
}
