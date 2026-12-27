import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { id } = await params
  const body = await request.json()
  const { status, items, subtotal, tax, total, notes } = body

  const updates: Record<string, unknown> = {}
  if (status !== undefined) updates.status = status
  if (items !== undefined) updates.items = items
  if (subtotal !== undefined) updates.subtotal = subtotal
  if (tax !== undefined) updates.tax = tax
  if (total !== undefined) updates.total = total
  if (notes !== undefined) updates.notes = notes

  const { data, error } = await supabase
    .from('orders')
    .update(updates)
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ order: data })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { id } = await params
  const { error } = await supabase.from('orders').delete().eq('id', id).eq('user_id', user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
