import { NextResponse } from 'next/server'
import { getAllCapabilities } from '@/modules/tax-compliance/adapters/index'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function GET() {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const capabilities = getAllCapabilities()
  return NextResponse.json(capabilities)
}
