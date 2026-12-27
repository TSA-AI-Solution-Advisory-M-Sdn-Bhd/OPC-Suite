/**
 * TaxService
 *
 * Orchestrates:
 * - Invoice creation / retrieval
 * - Adapter-based submission to govt authority
 * - Status sync
 * - Audit log persistence to tax_submissions
 */

import { createClient } from '@/lib/supabase/server'
import { getAdapter } from '../adapters/index'
import type { TaxInvoicePayload } from '../adapters/index'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CreateInvoiceInput {
  user_id: string
  country_code: string
  tax_type: string
  invoice_type?: 'invoice' | 'credit_note' | 'debit_note' | 'refund_note' | 'self_billed'
  invoice_number: string
  invoice_date?: string
  due_date?: string
  source_type?: 'sales_order' | 'purchase_order' | 'manual' | 'service_job'
  source_id?: string
  project_id?: string
  service_job_id?: string
  seller_name?: string
  seller_tin?: string
  seller_registration?: string
  seller_address?: string
  seller_msic?: string
  buyer_name?: string
  buyer_tin?: string
  buyer_registration?: string
  buyer_email?: string
  buyer_address?: string
  currency?: string
  exchange_rate?: number
  subtotal: number
  total_discount?: number
  total_tax: number
  total: number
  notes?: string
  metadata?: Record<string, unknown>
  lines: Array<{
    description: string
    classification?: string
    qty: number
    unit_price: number
    discount_pct?: number
    discount_amount?: number
    tax_rate_code?: string
    tax_rate?: number
    tax_amount: number
    subtotal: number
    total: number
  }>
}

// ─── Service ──────────────────────────────────────────────────────────────────

export async function createTaxInvoice(input: CreateInvoiceInput) {
  const supabase = await createClient()

  const { lines, ...invoiceData } = input

  const { data: invoice, error: invoiceErr } = await supabase
    .from('tax_invoices')
    .insert({
      ...invoiceData,
      invoice_type: invoiceData.invoice_type ?? 'invoice',
      currency:     invoiceData.currency ?? 'MYR',
      exchange_rate: invoiceData.exchange_rate ?? 1,
      total_discount: invoiceData.total_discount ?? 0,
    } as never)
    .select()
    .single()

  if (invoiceErr || !invoice) throw new Error(invoiceErr?.message ?? 'Failed to create tax invoice')

  const invoiceRow = invoice as { id: string }

  if (lines.length > 0) {
    const { error: lineErr } = await supabase
      .from('tax_invoice_lines')
      .insert(lines.map((l, i) => ({
        tax_invoice_id: invoiceRow.id,
        user_id: input.user_id,
        line_number: i + 1,
        ...l,
      })) as never)

    if (lineErr) throw new Error(lineErr.message)
  }

  return invoice
}

export async function submitTaxInvoice(invoiceId: string, userId: string) {
  const supabase = await createClient()

  const { data: invoice, error } = await supabase
    .from('tax_invoices')
    .select('*, tax_invoice_lines(*)')
    .eq('id', invoiceId)
    .eq('user_id', userId)
    .single()

  if (error || !invoice) throw new Error('Tax invoice not found')

  if (!['draft', 'invalid', 'rejected'].includes(invoice.govt_status ?? '')) {
    throw new Error(`Cannot submit invoice in status: ${invoice.govt_status}`)
  }

  const adapter = getAdapter(invoice.country_code)

  if (!adapter.capabilities.supports_live_submission) {
    throw new Error(`Live submission not supported for ${invoice.country_code}. Invoice saved as draft.`)
  }

  const credentials = await getUserTaxCredentials(userId, invoice.country_code)

  const lines = (invoice.tax_invoice_lines ?? []) as Array<{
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
  }>

  const payload: TaxInvoicePayload = {
    invoice_number:          invoice.invoice_number,
    invoice_type:            invoice.invoice_type as TaxInvoicePayload['invoice_type'],
    invoice_date:            invoice.invoice_date ?? new Date().toISOString().split('T')[0],
    currency:                invoice.currency ?? 'MYR',
    exchange_rate:           invoice.exchange_rate ?? 1,
    seller: {
      name:         invoice.seller_name ?? '',
      tin:          invoice.seller_tin ?? undefined,
      registration: invoice.seller_registration ?? undefined,
      address:      invoice.seller_address ?? undefined,
      msic:         invoice.seller_msic ?? undefined,
    },
    buyer: {
      name:         invoice.buyer_name ?? '',
      tin:          invoice.buyer_tin ?? undefined,
      registration: invoice.buyer_registration ?? undefined,
      address:      invoice.buyer_address ?? undefined,
      email:        invoice.buyer_email ?? undefined,
    },
    lines: lines.map((l) => ({
      description:     l.description,
      classification:  l.classification,
      qty:             l.qty,
      unit_price:      l.unit_price,
      discount_amount: l.discount_amount,
      tax_rate_code:   l.tax_rate_code,
      tax_rate:        l.tax_rate,
      tax_amount:      l.tax_amount,
      subtotal:        l.subtotal,
      total:           l.total,
    })),
    subtotal:        invoice.subtotal ?? 0,
    total_discount:  invoice.total_discount ?? 0,
    total_tax:       invoice.total_tax,
    total:           invoice.total,
  }

  await supabase
    .from('tax_invoices')
    .update({ govt_status: 'pending', submitted_at: new Date().toISOString() } as never)
    .eq('id', invoiceId)

  const result = await adapter.submit(payload, credentials)

  await supabase.from('tax_submissions').insert({
    user_id:          userId,
    tax_invoice_id:   invoiceId,
    country_code:     invoice.country_code,
    action:           'submit',
    status:           result.success ? 'success' : 'failed',
    request_payload:  payload as unknown as Record<string, unknown>,
    response_payload: result.raw_response ?? {},
    error_message:    result.error ?? null,
    http_status:      result.http_status ?? null,
  } as never)

  if (result.success) {
    await supabase
      .from('tax_invoices')
      .update({
        govt_status:          'pending',
        govt_uuid:            result.govt_uuid ?? null,
        govt_long_id:         result.govt_long_id ?? null,
        govt_submission_url:  result.govt_submission_url ?? null,
      } as never)
      .eq('id', invoiceId)
  } else {
    await supabase
      .from('tax_invoices')
      .update({ govt_status: 'draft', submitted_at: null } as never)
      .eq('id', invoiceId)
  }

  return result
}

export async function syncTaxInvoiceStatus(invoiceId: string, userId: string) {
  const supabase = await createClient()

  const { data: invoice, error } = await supabase
    .from('tax_invoices')
    .select('*')
    .eq('id', invoiceId)
    .eq('user_id', userId)
    .single()

  if (error || !invoice) throw new Error('Tax invoice not found')
  if (!invoice.govt_uuid) throw new Error('Invoice has no govt_uuid — not yet submitted')

  const adapter     = getAdapter(invoice.country_code)
  const credentials = await getUserTaxCredentials(userId, invoice.country_code)
  const status      = await adapter.getStatus(invoice.govt_uuid, credentials)

  // Persist audit log
  await supabase.from('tax_submissions').insert({
    user_id:          userId,
    tax_invoice_id:   invoiceId,
    country_code:     invoice.country_code,
    action:           'status_check',
    status:           'success',
    request_payload:  { govt_uuid: invoice.govt_uuid },
    response_payload: status.raw_response ?? {},
  } as never)

  const updates: Record<string, unknown> = {
    govt_status:           status.govt_status,
    govt_long_id:          status.govt_long_id ?? invoice.govt_long_id,
    govt_submission_url:   status.govt_submission_url ?? invoice.govt_submission_url,
    govt_validation_message: status.validation_message ?? null,
  }

  if (status.govt_status === 'valid') updates.validated_at = new Date().toISOString()
  if (status.govt_status === 'cancelled') updates.cancelled_at = new Date().toISOString()

  await supabase.from('tax_invoices').update(updates as never).eq('id', invoiceId)

  return status
}

export async function cancelTaxInvoice(invoiceId: string, userId: string, reason: string) {
  const supabase = await createClient()

  const { data: invoice, error } = await supabase
    .from('tax_invoices')
    .select('*')
    .eq('id', invoiceId)
    .eq('user_id', userId)
    .single()

  if (error || !invoice) throw new Error('Tax invoice not found')
  if (!invoice.govt_uuid) throw new Error('Invoice has no govt_uuid — not yet submitted')
  if (invoice.govt_status !== 'valid') throw new Error(`Can only cancel valid invoices (current: ${invoice.govt_status})`)

  const adapter     = getAdapter(invoice.country_code)
  const credentials = await getUserTaxCredentials(userId, invoice.country_code)
  const result      = await adapter.cancel(invoice.govt_uuid, reason, credentials)

  await supabase.from('tax_submissions').insert({
    user_id:          userId,
    tax_invoice_id:   invoiceId,
    country_code:     invoice.country_code,
    action:           'cancel',
    status:           result.success ? 'success' : 'failed',
    request_payload:  { govt_uuid: invoice.govt_uuid, reason },
    response_payload: result.raw_response ?? {},
    error_message:    result.error ?? null,
  } as never)

  if (result.success) {
    await supabase.from('tax_invoices').update({
      govt_status:  'cancelled',
      cancelled_at: new Date().toISOString(),
    } as never).eq('id', invoiceId)
  }

  return result
}

async function getUserTaxCredentials(userId: string, countryCode: string): Promise<Record<string, string>> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('user_profiles')
    .select('automation_settings')
    .eq('id', userId)
    .single()

  const taxSettings = (data?.automation_settings as Record<string, unknown>)?.tax_compliance_settings as Record<string, unknown> | undefined

  if (countryCode === 'MY') {
    const creds = (taxSettings?.my_credentials ?? {}) as Record<string, string>
    return {
      client_id:     creds.client_id     ?? process.env.LHDN_CLIENT_ID     ?? '',
      client_secret: creds.client_secret ?? process.env.LHDN_CLIENT_SECRET ?? '',
    }
  }
  return {}
}
