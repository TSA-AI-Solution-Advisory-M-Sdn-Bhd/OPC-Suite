import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { searchParams } = new URL(request.url)
  const country = searchParams.get('country')
  const year    = searchParams.get('year')

  let query = supabase
    .from('tax_returns')
    .select('*')
    .eq('user_id', user.id)
    .order('period_start', { ascending: false })

  if (country) query = query.eq('country_code', country)
  if (year)    query = query.gte('period_start', `${year}-01-01`).lte('period_start', `${year}-12-31`)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const body = await request.json()
  const { data, error } = await supabase
    .from('tax_returns')
    .insert({ ...body, user_id: user.id })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function PUT(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  // Compute and upsert a return period from actual invoice data
  const { country_code, tax_type, period_start, period_end } = await request.json()

  const { data: invoices, error: invErr } = await supabase
    .from('tax_invoices')
    .select('total_tax, source_type, govt_status')
    .eq('user_id', user.id)
    .eq('country_code', country_code)
    .eq('govt_status', 'valid')
    .gte('invoice_date', period_start)
    .lte('invoice_date', period_end)

  if (invErr) return NextResponse.json({ error: invErr.message }, { status: 500 })

  let output_tax = 0
  let input_tax  = 0
  for (const inv of invoices ?? []) {
    if (inv.source_type === 'purchase_order') input_tax  += Number(inv.total_tax)
    else                                       output_tax += Number(inv.total_tax)
  }

  const { data, error } = await supabase
    .from('tax_returns')
    .upsert({
      user_id: user.id,
      country_code,
      tax_type,
      period_start,
      period_end,
      total_output_tax: output_tax,
      total_input_tax:  input_tax,
      net_tax_payable:  output_tax - input_tax,
      invoice_count:    invoices?.length ?? 0,
      updated_at:       new Date().toISOString(),
    }, { onConflict: 'user_id,country_code,tax_type,period_start' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
