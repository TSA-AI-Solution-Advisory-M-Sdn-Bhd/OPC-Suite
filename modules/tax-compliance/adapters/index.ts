/**
 * Tax Compliance Adapter Registry
 *
 * Each country registers an adapter that conforms to TaxAdapter.
 * The registry resolves the right adapter by country code.
 * Unknown countries fall back to a generic draft-only adapter.
 */

// ─── Core adapter contract ───────────────────────────────────────────────────

export interface TaxParty {
  name: string
  tin?: string
  registration?: string
  address?: string
  email?: string
  msic?: string          // Malaysia-specific MSIC code
}

export interface TaxLineItem {
  description: string
  classification?: string
  qty: number
  unit_price: number
  discount_amount?: number
  tax_rate_code?: string
  tax_rate: number
  tax_amount: number
  subtotal: number
  total: number
}

export interface TaxInvoicePayload {
  invoice_number: string
  invoice_type: 'invoice' | 'credit_note' | 'debit_note' | 'refund_note' | 'self_billed'
  invoice_date: string         // ISO date
  currency: string
  exchange_rate: number
  seller: TaxParty
  buyer: TaxParty
  lines: TaxLineItem[]
  subtotal: number
  total_discount: number
  total_tax: number
  total: number
  reference_invoice_uuid?: string   // for CN/DN
  metadata?: Record<string, unknown>
}

export interface SubmitResult {
  success: boolean
  govt_uuid?: string
  govt_long_id?: string
  govt_submission_url?: string
  raw_response?: Record<string, unknown>
  error?: string
  http_status?: number
}

export interface StatusResult {
  govt_status: 'draft' | 'pending' | 'valid' | 'invalid' | 'cancelled' | 'rejected'
  govt_uuid?: string
  govt_long_id?: string
  govt_submission_url?: string
  validation_message?: string
  raw_response?: Record<string, unknown>
}

export interface CancelResult {
  success: boolean
  error?: string
  raw_response?: Record<string, unknown>
}

export interface FilingPeriod {
  period_start: string   // ISO date
  period_end: string
  due_date: string
  label: string          // e.g. "Jan–Feb 2026"
}

export interface CountryCapabilities {
  country_code: string
  country_name: string
  tax_types: string[]          // 'SST', 'GST', 'VAT', ...
  supports_einvoice: boolean
  supports_live_submission: boolean
  default_currency: string
  filing_frequency: 'monthly' | 'bimonthly' | 'quarterly' | 'annual'
  notes?: string
}

export interface TaxAdapter {
  capabilities: CountryCapabilities

  /** Transform our internal payload to country-specific format */
  buildSubmissionPayload(payload: TaxInvoicePayload): Record<string, unknown>

  /** Validate a tax ID / TIN format */
  validateTaxId(id: string): boolean

  /** Submit invoice to govt authority */
  submit(payload: TaxInvoicePayload, credentials: Record<string, string>): Promise<SubmitResult>

  /** Poll govt for current status of a submitted invoice */
  getStatus(govtUuid: string, credentials: Record<string, string>): Promise<StatusResult>

  /** Cancel a previously submitted invoice */
  cancel(govtUuid: string, reason: string, credentials: Record<string, string>): Promise<CancelResult>

  /** Return filing periods for a given year */
  getFilingPeriods(year: number): FilingPeriod[]
}

// ─── Registry ────────────────────────────────────────────────────────────────

import { MalaysiaAdapter } from './malaysia'
import { DRAFT_ADAPTERS, genericAdapter } from './countries'

const adapters: Record<string, TaxAdapter> = {
  MY: new MalaysiaAdapter(),
  ...DRAFT_ADAPTERS,
}

export function getAdapter(countryCode: string): TaxAdapter {
  return adapters[countryCode.toUpperCase()] ?? genericAdapter(countryCode)
}

export function getAllCapabilities(): CountryCapabilities[] {
  return Object.values(adapters).map((a) => a.capabilities)
}

export function getSupportedCountries(): string[] {
  return Object.keys(adapters)
}
