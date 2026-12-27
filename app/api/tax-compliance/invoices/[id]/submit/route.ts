import { NextRequest, NextResponse } from 'next/server'
import { submitTaxInvoice } from '@/modules/tax-compliance/services/taxService'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { id } = await params

  try {
    const result = await submitTaxInvoice(id, user.id)
    const status = result.success ? 200 : 422
    return NextResponse.json(result, { status })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 })
  }
}
