import type { CompanyInfo } from "@/hooks/useCompanyInfo";

export interface LetterheadOptions {
  title?: string;
  subtitle?: string;
  showFooter?: boolean;
}

/**
 * Build a full HTML document with company letterhead header and footer.
 * Used for payslips, sales orders, purchase orders, invoices, etc.
 */
export function buildLetterheadHTML(
  company: CompanyInfo,
  bodyHTML: string,
  options: LetterheadOptions = {}
): string {
  const { title, subtitle, showFooter = true } = options;

  const logoHTML = company.company_logo_url
    ? `<img src="${company.company_logo_url}" style="max-height:60px;max-width:180px;object-fit:contain" alt="${company.company_name}" />`
    : "";

  const contactParts: string[] = [];
  if (company.company_phone) contactParts.push(company.company_phone);
  if (company.company_email) contactParts.push(company.company_email);
  const contactLine = contactParts.join(" | ");

  const regParts: string[] = [];
  if (company.company_registration) regParts.push(`Reg: ${company.company_registration}`);
  if (company.company_tax_id) regParts.push(`Tax ID: ${company.company_tax_id}`);
  const regLine = regParts.join("  ·  ");

  return `<!DOCTYPE html>
<html>
<head>
<title>${title ? `${title} — ${company.company_name}` : company.company_name}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 0; margin: 0; }
  @media print { body { padding: 0; } @page { margin: 15mm 10mm; } }

  .lh-page { max-width: 800px; margin: 0 auto; padding: 24px; }

  .lh-header {
    display: flex; align-items: flex-start; gap: 16px;
    padding-bottom: 16px; margin-bottom: 20px;
    border-bottom: 2px solid #e2e8f0;
  }
  .lh-header-logo { flex-shrink: 0; }
  .lh-header-info { flex: 1; }
  .lh-company-name { font-size: 20px; font-weight: 700; color: #0f172a; line-height: 1.3; }
  .lh-company-address { font-size: 11px; color: #64748b; margin-top: 2px; white-space: pre-line; }
  .lh-company-contact { font-size: 11px; color: #64748b; margin-top: 2px; }
  .lh-company-reg { font-size: 10px; color: #94a3b8; margin-top: 2px; }

  .lh-doc-title { text-align: right; }
  .lh-doc-title h1 { font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
  .lh-doc-title p { font-size: 11px; color: #64748b; margin-top: 2px; }

  .lh-body { min-height: 400px; }

  .lh-footer {
    margin-top: 32px; padding-top: 12px;
    border-top: 1px solid #e2e8f0;
    font-size: 10px; color: #94a3b8; text-align: center;
  }

  table { width: 100%; border-collapse: collapse; }
  th { background: #f8fafc; padding: 8px 12px; text-align: left; font-size: 11px; color: #64748b; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; }
  td { padding: 8px 12px; font-size: 13px; border-bottom: 1px solid #f1f5f9; }
  .amount { text-align: right; font-variant-numeric: tabular-nums; }
  .total-row td { font-weight: 700; border-top: 2px solid #e2e8f0; }
</style>
</head>
<body>
<div class="lh-page">
  <div class="lh-header">
    <div class="lh-header-logo">${logoHTML}</div>
    <div class="lh-header-info">
      <div class="lh-company-name">${company.company_name}</div>
      ${company.company_address ? `<div class="lh-company-address">${company.company_address}</div>` : ""}
      ${contactLine ? `<div class="lh-company-contact">${contactLine}</div>` : ""}
      ${regLine ? `<div class="lh-company-reg">${regLine}</div>` : ""}
    </div>
    ${title ? `<div class="lh-doc-title"><h1>${title}</h1>${subtitle ? `<p>${subtitle}</p>` : ""}</div>` : ""}
  </div>

  <div class="lh-body">
    ${bodyHTML}
  </div>

  ${showFooter ? `
  <div class="lh-footer">
    <p>This is a computer-generated document. ${company.company_name}${company.company_registration ? ` (${company.company_registration})` : ""}</p>
  </div>` : ""}
</div>
</body>
</html>`;
}
