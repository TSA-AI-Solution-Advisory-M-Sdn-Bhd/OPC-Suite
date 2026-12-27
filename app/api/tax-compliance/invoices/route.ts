import { NextRequest, NextResponse } from 'next/server'
import { createTaxInvoice } from '@/modules/tax-compliance/services/taxService'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { searchParams } = new URL(request.url)
  const country   = searchParams.get('country')
  const status    = searchParams.get('status')
  const q         = searchParams.get('q')
  const source_type = searchParams.get('source_type')
  const projectId = searchParams.get('project_id')
  const serviceJobId = searchParams.get('service_job_id')

  let query = supabase
    .from('tax_invoices')
    .select('*, projects(id, project_number, title), service_jobs(id, title)')
    .eq('user_id', user.id)
    .order('invoice_date', { ascending: false })

  if (country)      query = query.eq('country_code', country)
  if (status)       query = query.eq('govt_status', status)
  if (source_type)  query = query.eq('source_type', source_type)
  if (q)            query = query.or(`invoice_number.ilike.%${q}%,buyer_name.ilike.%${q}%,seller_name.ilike.%${q}%`)
  if (projectId)    query = query.eq('project_id', projectId)
  if (serviceJobId) query = query.eq('service_job_id', serviceJobId)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const body = await request.json()

  try {
    const invoice = await createTaxInvoice({ ...body, user_id: user.id })
    return NextResponse.json(invoice, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
