/**
 * Malaysia Tax Adapter — LIVE
 *
 * Integrates with LHDN MyInvois API for:
 * - e-Invoice submission (SST + standard)
 * - Status polling
 * - Cancellation
 *
 * Credentials (set in .env.local):
 *   LHDN_CLIENT_ID      — MyInvois API client_id
 *   LHDN_CLIENT_SECRET  — MyInvois API client_secret
 *   LHDN_ENVIRONMENT    — 'sandbox' | 'production' (default: sandbox)
 *
 * Docs: https://sdk.myinvois.hasil.gov.my/
 */

import type {
  TaxAdapter,
  TaxInvoicePayload,
  SubmitResult,
  StatusResult,
  CancelResult,
  FilingPeriod,
  CountryCapabilities,
} from './index'

const SANDBOX_BASE = 'https://preprod-api.myinvois.hasil.gov.my'
const PROD_BASE    = 'https://api.myinvois.hasil.gov.my'

function getBaseUrl(): string {
  const env = process.env.LHDN_ENVIRONMENT ?? 'sandbox'
  return env === 'production' ? PROD_BASE : SANDBOX_BASE
}

async function getAccessToken(credentials: Record<string, string>): Promise<string> {
  const clientId     = credentials.client_id     ?? process.env.LHDN_CLIENT_ID     ?? ''
  const clientSecret = credentials.client_secret ?? process.env.LHDN_CLIENT_SECRET ?? ''

  if (!clientId || !clientSecret) {
    throw new Error('Malaysia adapter: LHDN_CLIENT_ID / LHDN_CLIENT_SECRET not configured')
  }

  const base = getBaseUrl()
  const res = await fetch(`${base}/connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type:    'client_credentials',
      client_id:     clientId,
      client_secret: clientSecret,
      scope:         'InvoicingAPI',
    }),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`LHDN token error ${res.status}: ${text}`)
  }

  const data = await res.json()
  return data.access_token as string
}

export class MalaysiaAdapter implements TaxAdapter {
  capabilities: CountryCapabilities = {
    country_code: 'MY',
    country_name: 'Malaysia',
    tax_types: ['SST', 'e-Invoice'],
    supports_einvoice: true,
    supports_live_submission: true,
    default_currency: 'MYR',
    filing_frequency: 'bimonthly',
    notes: 'Mandatory e-Invoice for companies above RM 100M turnover from Aug 2024. Phased rollout continues.',
  }

  validateTaxId(id: string): boolean {
    // Malaysia TIN: 12-13 digits, prefix C (company) or SG/OG/D/CS/F (individual/other)
    return /^(C|SG|OG|D|CS|F)\d{10,11}$/.test(id.trim().toUpperCase())
  }

  buildSubmissionPayload(payload: TaxInvoicePayload): Record<string, unknown> {
    const invoiceTypeCodeMap: Record<string, string> = {
      invoice:      '01',
      credit_note:  '02',
      debit_note:   '03',
      refund_note:  '04',
      self_billed:  '11',
    }

    const lines = payload.lines.map((l, i) => ({
      ID: String(i + 1),
      InvoicedQuantity: { _: l.qty, unitCode: 'C62' },
      LineExtensionAmount: { _: l.subtotal, currencyID: payload.currency },
      AllowanceCharge: l.discount_amount
        ? [{ ChargeIndicator: false, Amount: { _: l.discount_amount, currencyID: payload.currency } }]
        : [],
      TaxTotal: {
        TaxAmount: { _: l.tax_amount, currencyID: payload.currency },
        TaxSubtotal: [{
          TaxableAmount: { _: l.subtotal, currencyID: payload.currency },
          TaxAmount:     { _: l.tax_amount, currencyID: payload.currency },
          TaxCategory: {
            ID: l.tax_rate_code ?? 'E',
            Percent: l.tax_rate,
            TaxScheme: { ID: 'OTH', AgencyID: '6', AgencyName: 'UN/ECE 5153' },
          },
        }],
      },
      Item: {
        CommodityClassification: { ItemClassificationCode: { _: l.classification ?? '022', listID: 'CLASS' } },
        Description: l.description,
      },
      Price: { PriceAmount: { _: l.unit_price, currencyID: payload.currency } },
      ItemPriceExtension: { Amount: { _: l.total, currencyID: payload.currency } },
    }))

    return {
      _D: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
      _A: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
      _B: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
      Invoice: [{
        ID: payload.invoice_number,
        IssueDate: payload.invoice_date,
        IssueTime: '00:00:00Z',
        InvoiceTypeCode: { _: invoiceTypeCodeMap[payload.invoice_type] ?? '01', listVersionID: '1.0' },
        DocumentCurrencyCode: payload.currency,
        TaxCurrencyCode: 'MYR',
        BillingReference: payload.reference_invoice_uuid
          ? [{ InvoiceDocumentReference: { ID: payload.reference_invoice_uuid } }]
          : [],
        AccountingSupplierParty: {
          Party: {
            IndustryClassificationCode: { _: payload.seller.msic ?? '00000', name: 'N/A' },
            PartyIdentification: [
              { ID: { _: payload.seller.tin ?? '', schemeID: 'TIN' } },
              { ID: { _: payload.seller.registration ?? '', schemeID: 'BRN' } },
            ],
            PostalAddress: { AddressLine: [{ Line: payload.seller.address ?? '' }], Country: { IdentificationCode: 'MYS' } },
            PartyLegalEntity: { RegistrationName: payload.seller.name },
            Contact: {},
          },
        },
        AccountingCustomerParty: {
          Party: {
            PartyIdentification: [
              { ID: { _: payload.buyer.tin ?? '', schemeID: 'TIN' } },
            ],
            PostalAddress: { AddressLine: [{ Line: payload.buyer.address ?? '' }], Country: { IdentificationCode: 'MYS' } },
            PartyLegalEntity: { RegistrationName: payload.buyer.name },
            Contact: { ElectronicMail: payload.buyer.email ?? '' },
          },
        },
        TaxTotal: [{
          TaxAmount: { _: payload.total_tax, currencyID: payload.currency },
          TaxSubtotal: [{
            TaxableAmount: { _: payload.subtotal, currencyID: payload.currency },
            TaxAmount:     { _: payload.total_tax, currencyID: payload.currency },
            TaxCategory:   { ID: 'E', Percent: 0, TaxScheme: { ID: 'OTH', AgencyID: '6', AgencyName: 'UN/ECE 5153' } },
          }],
        }],
        LegalMonetaryTotal: {
          LineExtensionAmount:  { _: payload.subtotal,        currencyID: payload.currency },
          TaxExclusiveAmount:   { _: payload.subtotal,        currencyID: payload.currency },
          TaxInclusiveAmount:   { _: payload.total,           currencyID: payload.currency },
          AllowanceTotalAmount: { _: payload.total_discount,  currencyID: payload.currency },
          PayableAmount:        { _: payload.total,           currencyID: payload.currency },
        },
        InvoiceLine: lines,
      }],
    }
  }

  async submit(payload: TaxInvoicePayload, credentials: Record<string, string>): Promise<SubmitResult> {
    try {
      const token   = await getAccessToken(credentials)
      const base    = getBaseUrl()
      const body    = this.buildSubmissionPayload(payload)

      const res = await fetch(`${base}/api/v1.0/documentsubmissions`, {
        method: 'POST',
        headers: {
          'Content-Type':  'application/json',
          Authorization:   `Bearer ${token}`,
        },
        body: JSON.stringify({ documents: [{ format: 'JSON', document: Buffer.from(JSON.stringify(body)).toString('base64'), documentHash: '', codeNumber: payload.invoice_number }] }),
      })

      const data = await res.json() as Record<string, unknown>

      if (!res.ok) {
        return { success: false, error: JSON.stringify(data), http_status: res.status, raw_response: data }
      }

      const accepted = (data.acceptedDocuments as Array<{ uuid: string; invoiceCodeNumber: string }> | undefined) ?? []
      const first = accepted[0]

      return {
        success:              true,
        govt_uuid:            first?.uuid,
        govt_long_id:         undefined,
        govt_submission_url:  first ? `${getBaseUrl().replace('api.', 'myinvois.')}/documents/${first.uuid}/details` : undefined,
        raw_response:         data,
        http_status:          res.status,
      }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  }

  async getStatus(govtUuid: string, credentials: Record<string, string>): Promise<StatusResult> {
    try {
      const token = await getAccessToken(credentials)
      const base  = getBaseUrl()

      const res = await fetch(`${base}/api/v1.0/documents/${govtUuid}/details`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      const data = await res.json() as Record<string, unknown>

      const statusMap: Record<string, StatusResult['govt_status']> = {
        Valid:     'valid',
        Invalid:   'invalid',
        Cancelled: 'cancelled',
        Submitted: 'pending',
        Rejected:  'rejected',
      }

      const raw = data.status as string | undefined
      return {
        govt_status:         statusMap[raw ?? ''] ?? 'pending',
        govt_uuid:           data.uuid as string | undefined,
        govt_long_id:        data.longId as string | undefined,
        govt_submission_url: data.longId ? `${PROD_BASE.replace('api.', 'myinvois.')}/documents/${data.longId}/details` : undefined,
        validation_message:  (data.validationResults as Record<string, unknown> | undefined)
                               ? JSON.stringify(data.validationResults)
                               : undefined,
        raw_response: data,
      }
    } catch (err) {
      return { govt_status: 'pending', validation_message: String(err) }
    }
  }

  async cancel(govtUuid: string, reason: string, credentials: Record<string, string>): Promise<CancelResult> {
    try {
      const token = await getAccessToken(credentials)
      const base  = getBaseUrl()

      const res = await fetch(`${base}/api/v1.0/documents/state/${govtUuid}/state`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'cancelled', reason }),
      })

      const data = await res.json() as Record<string, unknown>
      return { success: res.ok, raw_response: data, error: res.ok ? undefined : JSON.stringify(data) }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  }

  getFilingPeriods(year: number): FilingPeriod[] {
    // SST is bimonthly: Jan-Feb, Mar-Apr, May-Jun, Jul-Aug, Sep-Oct, Nov-Dec
    const months = [
      ['01', '02', 'Jan–Feb'],
      ['03', '04', 'Mar–Apr'],
      ['05', '06', 'May–Jun'],
      ['07', '08', 'Jul–Aug'],
      ['09', '10', 'Sep–Oct'],
      ['11', '12', 'Nov–Dec'],
    ]

    return months.map(([startM, endM, label]) => {
      const endDay = endM === '02' ? '28' : '30'
      // SST due: last day of the month following the period end
      const dueMonth = String(Number(endM) + 1).padStart(2, '0')
      const dueYear  = dueMonth === '01' ? year + 1 : year
      return {
        period_start: `${year}-${startM}-01`,
        period_end:   `${year}-${endM}-${endDay}`,
        due_date:     `${dueYear}-${dueMonth}-30`,
        label:        `${label} ${year}`,
      }
    })
  }
}
