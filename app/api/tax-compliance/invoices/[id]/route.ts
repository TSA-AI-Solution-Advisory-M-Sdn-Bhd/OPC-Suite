import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { id } = await params
  const { data, error } = await supabase
    .from('tax_invoices')
    .select('*, tax_invoice_lines(*), tax_submissions(*)')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 404 })
  return NextResponse.json(data)
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { id } = await params
  const body  = await request.json()

  // Prevent overwriting govt fields from client
  const { govt_uuid, govt_long_id, govt_status, govt_submission_url, ...safeUpdates } = body
  void govt_uuid; void govt_long_id; void govt_status; void govt_submission_url

  const { data, error } = await supabase
    .from('tax_invoices')
    .update({ ...safeUpdates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { id } = await params

  // Only allow deleting drafts
  const { data: invoice } = await supabase
    .from('tax_invoices')
    .select('govt_status')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!invoice) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (invoice.govt_status !== 'draft') {
    return NextResponse.json({ error: 'Only draft invoices can be deleted' }, { status: 400 })
  }

  const { error } = await supabase
    .from('tax_invoices')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
