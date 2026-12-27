import { NextRequest, NextResponse } from 'next/server'
import { cancelTaxInvoice } from '@/modules/tax-compliance/services/taxService'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { id } = await params
  const body  = await request.json()
  const reason = body.reason ?? 'Cancelled by user'

  try {
    const result = await cancelTaxInvoice(id, user.id, reason)
    const status = result.success ? 200 : 422
    return NextResponse.json(result, { status })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 })
  }
}
