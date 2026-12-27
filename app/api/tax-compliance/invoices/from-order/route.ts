/**
 * POST /api/tax-compliance/invoices/from-order
 * Creates a draft tax invoice pre-filled from a sales or purchase order.
 * Body: { source_type: 'sales_order' | 'purchase_order', source_id: string, country_code: string }
 */
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { source_type, source_id, country_code } = await request.json()

  if (!source_type || !source_id) {
    return NextResponse.json({ error: 'source_type and source_id are required' }, { status: 400 })
  }

  const taxType: Record<string, string> = { MY: 'SST', SG: 'GST', ID: 'PPN', TH: 'VAT' }
  const currency: Record<string, string> = { MY: 'MYR', SG: 'SGD', ID: 'IDR', TH: 'THB' }

  if (source_type === 'sales_order') {
    // Idempotency: return existing invoice if already created for this SO
    const { data: existing } = await supabase
      .from('tax_invoices')
      .select('id, invoice_number, govt_status')
      .eq('source_type', 'sales_order')
      .eq('source_id', source_id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (existing) {
      return NextResponse.json({
        ...existing,
        _idempotent: true,
      })
    }

    const { data: order, error } = await supabase
      .from('sales_orders')
      .select('*, sales_order_items(*), contacts(*)')
      .eq('id', source_id)
      .eq('user_id', user.id)
      .single()

    if (error || !order) return NextResponse.json({ error: 'Sales order not found' }, { status: 404 })

    const cc = country_code ?? 'MY'
    const items = (order.sales_order_items ?? []) as Array<{
      description?: string
      qty: number
      unit_price: number
      discount_pct?: number
      total?: number
    }>

    const lines = items.map((item) => {
      const subtotal = Number(item.qty) * Number(item.unit_price)
      const discount = subtotal * (Number(item.discount_pct ?? 0) / 100)
      const total = Number(item.total ?? subtotal - discount)
      return {
        description: item.description ?? 'Item',
        qty:         Number(item.qty),
        unit_price:  Number(item.unit_price),
        tax_rate:    0,
        tax_amount:  0,
        subtotal,
        total,
      }
    })

    const total     = lines.reduce((s, l) => s + l.total, 0)
    const subtotal  = lines.reduce((s, l) => s + l.subtotal, 0)
    const total_tax = 0

    const invoiceNumber = `INV-SO-${source_id.slice(0, 6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`

    const { data: invoice, error: invErr } = await supabase
      .from('tax_invoices')
      .insert({
        user_id:       user.id,
        country_code:  cc,
        tax_type:      taxType[cc] ?? 'VAT',
        invoice_type:  'invoice',
        invoice_number: invoiceNumber,
        source_type:   'sales_order',
        source_id,
        buyer_name:    (order.contacts as Record<string, string> | null)?.name ?? null,
        currency:      currency[cc] ?? 'USD',
        subtotal,
        total_tax,
        total,
        total_discount: 0,
      })
      .select()
      .single()

    if (invErr) return NextResponse.json({ error: invErr.message }, { status: 500 })

    if (lines.length > 0) {
      await supabase.from('tax_invoice_lines').insert(
        lines.map((l, i) => ({ ...l, tax_invoice_id: invoice.id, user_id: user.id, line_number: i + 1 }))
      )
    }

    return NextResponse.json(invoice, { status: 201 })
  }

  if (source_type === 'purchase_order') {
    const { data: order, error } = await supabase
      .from('purchase_orders')
      .select('*, purchase_order_items(*), suppliers(*)')
      .eq('id', source_id)
      .eq('user_id', user.id)
      .single()

    if (error || !order) return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })

    const cc = country_code ?? 'MY'
    const items = (order.purchase_order_items ?? []) as Array<{
      description?: string
      qty: number
      unit_price: number
      total?: number
    }>

    const lines = items.map((item) => {
      const subtotal = Number(item.qty) * Number(item.unit_price)
      return {
        description: item.description ?? 'Item',
        qty:         Number(item.qty),
        unit_price:  Number(item.unit_price),
        tax_rate:    0,
        tax_amount:  0,
        subtotal,
        total: Number(item.total ?? subtotal),
      }
    })

    const total     = lines.reduce((s, l) => s + l.total, 0)
    const subtotal  = lines.reduce((s, l) => s + l.subtotal, 0)

    const invoiceNumber = `INV-PO-${source_id.slice(0, 6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`

    const supplierRecord = (order as unknown as Record<string, unknown>).suppliers as Record<string, string> | null

    const { data: invoice, error: invErr } = await supabase
      .from('tax_invoices')
      .insert({
        user_id:       user.id,
        country_code:  cc,
        tax_type:      taxType[cc] ?? 'VAT',
        invoice_type:  'self_billed',
        invoice_number: invoiceNumber,
        source_type:   'purchase_order',
        source_id,
        seller_name:   supplierRecord?.name ?? null,
        currency:      currency[cc] ?? 'USD',
        subtotal,
        total_tax:     0,
        total,
        total_discount: 0,
      })
      .select()
      .single()

    if (invErr) return NextResponse.json({ error: invErr.message }, { status: 500 })

    if (lines.length > 0) {
      await supabase.from('tax_invoice_lines').insert(
        lines.map((l, i) => ({ ...l, tax_invoice_id: invoice.id, user_id: user.id, line_number: i + 1 }))
      )
    }

    return NextResponse.json(invoice, { status: 201 })
  }

  return NextResponse.json({ error: 'Invalid source_type' }, { status: 400 })
}
