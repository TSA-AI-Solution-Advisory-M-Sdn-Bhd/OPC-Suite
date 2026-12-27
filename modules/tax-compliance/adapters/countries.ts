/**
 * Draft-only tax adapters. None of these countries has a live government
 * integration yet: each one validates tax IDs, shapes a submission payload
 * and lists filing periods, and refuses to submit or cancel.
 * Malaysia (LHDN MyInvois) is live and lives in ./malaysia.
 */
import type { CountryCapabilities, FilingPeriod, TaxAdapter, TaxInvoicePayload } from './index'

interface DraftSpec {
  capabilities: CountryCapabilities
  validateTaxId: (id: string) => boolean
  getFilingPeriods: (year: number) => FilingPeriod[]
  /** Defaults to the internal payload tagged with the country code. */
  buildSubmissionPayload?: (payload: TaxInvoicePayload) => Record<string, unknown>
  submitError?: string
  cancelError?: string
}

function draftAdapter(spec: DraftSpec): TaxAdapter {
  const { capabilities } = spec
  return {
    capabilities,
    validateTaxId: spec.validateTaxId,
    buildSubmissionPayload:
      spec.buildSubmissionPayload ?? ((payload) => ({ ...payload, country_code: capabilities.country_code })),
    getFilingPeriods: spec.getFilingPeriods,
    submit: async () => ({ success: false, error: spec.submitError ?? 'Not yet supported' }),
    getStatus: async () => ({ govt_status: 'draft' }),
    cancel: async () => ({ success: false, error: spec.cancelError ?? 'Not yet supported' }),
  }
}

// ─── Filing period builders ──────────────────────────────────────────────────

/** Calendar quarters. `due` holds the MM-DD due date of Q1–Q4; Q4 falls in the next year. */
function quarterly(year: number, due: [string, string, string, string]): FilingPeriod[] {
  const ends = ['03-31', '06-30', '09-30', '12-31']
  return ends.map((end, i) => ({
    period_start: `${year}-${String(i * 3 + 1).padStart(2, '0')}-01`,
    period_end: `${year}-${end}`,
    due_date: `${i === 3 ? year + 1 : year}-${due[i]}`,
    label: `Q${i + 1} ${year}`,
  }))
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FIXED_MONTH_ENDS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/** Months with a fixed 28-day February, short labels, due on `dueDay` of the next month. */
function monthlyFixed(year: number, dueDay: string): FilingPeriod[] {
  return SHORT_MONTHS.map((label, i) => {
    const m = String(i + 1).padStart(2, '0')
    const dueMonth = i === 11 ? '01' : String(i + 2).padStart(2, '0')
    return {
      period_start: `${year}-${m}-01`,
      period_end: `${year}-${m}-${FIXED_MONTH_ENDS[i]}`,
      due_date: `${i === 11 ? year + 1 : year}-${dueMonth}-${dueDay}`,
      label: `${label} ${year}`,
    }
  })
}

/** Months with their real last day, long labels, due on `dueDay` of the next month. */
function monthlyCalendar(year: number, dueDay: number): FilingPeriod[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = String(i + 1).padStart(2, '0')
    const dueMonth = i === 11 ? '01' : String(i + 2).padStart(2, '0')
    return {
      period_start: `${year}-${month}-01`,
      period_end: `${year}-${month}-${new Date(year, i + 1, 0).getDate()}`,
      due_date: `${i === 11 ? year + 1 : year}-${dueMonth}-${dueDay}`,
      label: `${new Date(year, i).toLocaleString('en', { month: 'long' })} ${year}`,
    }
  })
}

/** Payload shape shared by the Peppol-style and generic drafts. */
function summaryPayload(format: string, payload: TaxInvoicePayload): Record<string, unknown> {
  return {
    _format: format,
    invoice_number: payload.invoice_number,
    issue_date: payload.invoice_date,
    seller: payload.seller,
    buyer: payload.buyer,
    lines: payload.lines,
    totals: { subtotal: payload.subtotal, tax: payload.total_tax, total: payload.total },
  }
}

// ─── Countries ───────────────────────────────────────────────────────────────

export const DRAFT_ADAPTERS: Record<string, TaxAdapter> = {
  // GST 9% (from Jan 2024). IRAS, Peppol BIS Billing 3.0.
  SG: draftAdapter({
    capabilities: {
      country_code: 'SG',
      country_name: 'Singapore',
      tax_types: ['GST'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'SGD',
      filing_frequency: 'quarterly',
      notes: 'Peppol e-Invoice network. GST 9% from Jan 2024. Live submission coming soon.',
    },
    // GST Reg: M/T/S/R followed by 8 digits + 1 check letter
    validateTaxId: (id) => /^[MTRGS]\d{8}[A-Z]$/.test(id.trim().toUpperCase()),
    buildSubmissionPayload: (payload) => summaryPayload('Peppol-BIS-3.0', payload),
    getFilingPeriods: (year) => quarterly(year, ['04-30', '07-31', '10-31', '01-31']),
    submitError: 'Singapore live submission not yet implemented. Configure Peppol access point credentials.',
    cancelError: 'Singapore live cancellation not yet implemented.',
  }),

  ID: draftAdapter({
    capabilities: {
      country_code: 'ID',
      country_name: 'Indonesia',
      tax_types: ['PPN'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'IDR',
      filing_frequency: 'monthly',
      notes: 'e-Faktur system for VAT invoices. NPWP required as tax ID. Live submission coming soon.',
    },
    // NPWP: 15 or 16 digits
    validateTaxId: (id) => /^\d{15,16}$/.test(id.replace(/[.\-]/g, '')),
    buildSubmissionPayload: (payload) => ({
      _format: 'e-Faktur',
      fm_kd_jenis_transaksi: '01',
      fm_fg_pengganti: '0',
      invoice_number: payload.invoice_number,
      tanggal_faktur: payload.invoice_date,
      npwp_penjual: payload.seller.tin ?? '',
      nama_penjual: payload.seller.name,
      npwp_pembeli: payload.buyer.tin ?? '',
      nama_pembeli: payload.buyer.name,
      dpp: payload.subtotal,
      ppn: payload.total_tax,
      total: payload.total,
      items: payload.lines,
    }),
    getFilingPeriods: (year) => monthlyCalendar(year, 31),
    submitError: 'Indonesia e-Faktur live submission not yet implemented.',
    cancelError: 'Indonesia e-Faktur live cancellation not yet implemented.',
  }),

  TH: draftAdapter({
    capabilities: {
      country_code: 'TH',
      country_name: 'Thailand',
      tax_types: ['VAT'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'THB',
      filing_frequency: 'monthly',
      notes: 'e-Tax Invoice via Revenue Department. VAT 7%. Live submission coming soon.',
    },
    // TIN: 13 digits
    validateTaxId: (id) => /^\d{13}$/.test(id.replace(/[-\s]/g, '')),
    buildSubmissionPayload: (payload) => ({
      _format: 'RD-eTax',
      document_type: payload.invoice_type === 'credit_note' ? 'CREDITNOTE' : 'TAXINVOICE',
      document_number: payload.invoice_number,
      issue_date: payload.invoice_date,
      seller_tax_id: payload.seller.tin ?? '',
      seller_name: payload.seller.name,
      buyer_tax_id: payload.buyer.tin ?? '',
      buyer_name: payload.buyer.name,
      currency: payload.currency,
      subtotal: payload.subtotal,
      vat_amount: payload.total_tax,
      grand_total: payload.total,
      items: payload.lines,
    }),
    // VAT-3 due by the 15th of the following month (online: 23rd)
    getFilingPeriods: (year) => monthlyCalendar(year, 15),
    submitError: 'Thailand e-Tax Invoice live submission not yet implemented.',
    cancelError: 'Thailand e-Tax Invoice live cancellation not yet implemented.',
  }),

  US: draftAdapter({
    capabilities: {
      country_code: 'US',
      country_name: 'United States',
      tax_types: ['SALES_TAX'],
      supports_einvoice: false,
      supports_live_submission: false,
      default_currency: 'USD',
      filing_frequency: 'quarterly',
    },
    // EIN: 9 digits
    validateTaxId: (id) => /^\d{9}$/.test(id.trim()),
    getFilingPeriods: (year) => quarterly(year, ['04-30', '07-31', '10-31', '01-31']),
  }),

  GB: draftAdapter({
    capabilities: {
      country_code: 'GB',
      country_name: 'United Kingdom',
      tax_types: ['VAT'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'GBP',
      filing_frequency: 'quarterly',
      notes: 'Making Tax Digital (MTD)',
    },
    // VAT: 9 or 12 digits
    validateTaxId: (id) => /^\d{9}$|^\d{12}$/.test(id.trim()),
    getFilingPeriods: (year) => quarterly(year, ['04-30', '07-31', '10-31', '01-31']),
  }),

  AU: draftAdapter({
    capabilities: {
      country_code: 'AU',
      country_name: 'Australia',
      tax_types: ['GST'],
      supports_einvoice: false,
      supports_live_submission: false,
      default_currency: 'AUD',
      filing_frequency: 'quarterly',
      notes: 'BAS lodgement',
    },
    // ABN: 11 digits
    validateTaxId: (id) => /^\d{11}$/.test(id.trim()),
    getFilingPeriods: (year) => quarterly(year, ['04-28', '07-28', '10-28', '02-28']),
  }),

  IN: draftAdapter({
    capabilities: {
      country_code: 'IN',
      country_name: 'India',
      tax_types: ['GST', 'IGST', 'CGST', 'SGST'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'INR',
      filing_frequency: 'monthly',
      notes: 'GST e-Invoice via IRP/NIC',
    },
    // GSTIN: 15 chars (2 state + 10 PAN + 1 entity + 1 Z + 1 check)
    validateTaxId: (id) => /^[0-9A-Z]{15}$/.test(id.trim().toUpperCase()),
    getFilingPeriods: (year) => monthlyFixed(year, '20'),
  }),

  DE: draftAdapter({
    capabilities: {
      country_code: 'DE',
      country_name: 'Germany',
      tax_types: ['UST'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'EUR',
      filing_frequency: 'monthly',
      notes: 'Umsatzsteuervoranmeldung',
    },
    // VAT ID: DE followed by 9 digits
    validateTaxId: (id) => /^DE\d{9}$/.test(id.trim().toUpperCase()),
    getFilingPeriods: (year) => monthlyFixed(year, '10'),
  }),

  JP: draftAdapter({
    capabilities: {
      country_code: 'JP',
      country_name: 'Japan',
      tax_types: ['CT'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'JPY',
      filing_frequency: 'annual',
      notes: 'インボイス制度',
    },
    // 法人番号 (Corporate Number): 13 digits
    validateTaxId: (id) => /^\d{13}$/.test(id.trim()),
    getFilingPeriods: (year) => [
      { period_start: `${year}-01-01`, period_end: `${year}-12-31`, due_date: `${year + 1}-03-31`, label: `FY ${year}` },
    ],
  }),

  AE: draftAdapter({
    capabilities: {
      country_code: 'AE',
      country_name: 'UAE',
      tax_types: ['VAT'],
      supports_einvoice: false,
      supports_live_submission: false,
      default_currency: 'AED',
      filing_frequency: 'quarterly',
    },
    // TRN: 15 digits
    validateTaxId: (id) => /^\d{15}$/.test(id.trim()),
    getFilingPeriods: (year) => quarterly(year, ['04-28', '07-28', '10-28', '01-28']),
  }),

  SA: draftAdapter({
    capabilities: {
      country_code: 'SA',
      country_name: 'Saudi Arabia',
      tax_types: ['VAT'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'SAR',
      filing_frequency: 'quarterly',
      notes: 'ZATCA e-Invoice (Fatoorah)',
    },
    // VAT number: 15 digits
    validateTaxId: (id) => /^\d{15}$/.test(id.trim()),
    getFilingPeriods: (year) => quarterly(year, ['04-30', '07-30', '10-30', '01-30']),
  }),

  PH: draftAdapter({
    capabilities: {
      country_code: 'PH',
      country_name: 'Philippines',
      tax_types: ['VAT'],
      supports_einvoice: false,
      supports_live_submission: false,
      default_currency: 'PHP',
      filing_frequency: 'quarterly',
    },
    // TIN: 12 digits
    validateTaxId: (id) => /^\d{12}$/.test(id.trim()),
    getFilingPeriods: (year) => quarterly(year, ['04-25', '07-25', '10-25', '01-25']),
  }),

  VN: draftAdapter({
    capabilities: {
      country_code: 'VN',
      country_name: 'Vietnam',
      tax_types: ['VAT'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'VND',
      filing_frequency: 'monthly',
    },
    // Tax code: 10 or 13 digits
    validateTaxId: (id) => /^\d{10}$|^\d{13}$/.test(id.trim()),
    getFilingPeriods: (year) => monthlyFixed(year, '20'),
  }),

  KR: draftAdapter({
    capabilities: {
      country_code: 'KR',
      country_name: 'South Korea',
      tax_types: ['VAT'],
      supports_einvoice: true,
      supports_live_submission: false,
      default_currency: 'KRW',
      filing_frequency: 'quarterly',
      notes: '전자세금계산서',
    },
    // 사업자등록번호 (Business Registration Number): 10 digits
    validateTaxId: (id) => /^\d{10}$/.test(id.trim()),
    getFilingPeriods: (year) => quarterly(year, ['04-25', '07-25', '10-25', '01-25']),
  }),
}

/** Fallback for countries without an adapter: no tax ID rules, draft invoices only. */
export function genericAdapter(countryCode: string): TaxAdapter {
  return draftAdapter({
    capabilities: {
      country_code: countryCode,
      country_name: countryCode,
      tax_types: ['VAT'],
      supports_einvoice: false,
      supports_live_submission: false,
      default_currency: 'USD',
      filing_frequency: 'quarterly',
      notes: `No live integration available for ${countryCode}. Draft invoices only.`,
    },
    validateTaxId: () => true,
    buildSubmissionPayload: (payload) => summaryPayload('generic', payload),
    getFilingPeriods: (year) => quarterly(year, ['04-30', '07-31', '10-31', '01-31']),
    submitError: `No live e-Invoice integration for ${countryCode}.`,
    cancelError: `No live cancellation for ${countryCode}.`,
  })
}
