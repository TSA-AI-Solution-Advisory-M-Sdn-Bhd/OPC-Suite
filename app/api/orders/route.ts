import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

function generateOrderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const rand = Math.floor(Math.random() * 9000 + 1000)
  return `ORD-${date}-${rand}`
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const body = await request.json()
  const { contact_id, deal_id, items = [], subtotal = 0, tax = 0, total = 0, notes, source = 'manual' } = body

  const { data, error } = await supabase.from('orders').insert({
    user_id: user.id,
    contact_id: contact_id || null,
    deal_id: deal_id || null,
    order_number: generateOrderNumber(),
    status: 'pending',
    items,
    subtotal,
    tax,
    total,
    notes: notes || null,
    source,
  }).select().single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ order: data })
}

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')

  let query = supabase
    .from('orders')
    .select('*, contacts(name, company), deals(title)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (status) query = query.eq('status', status)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ orders: data })
}
