import { NextRequest, NextResponse } from 'next/server'
import { embedContactActivity } from '@/lib/openai/rag'
import { getUserOpenAIKey } from '@/lib/openai/client'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(request: NextRequest) {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { activityId, title, description, contactId, dealId } = await request.json()
  if (!activityId) return NextResponse.json({ error: 'activityId required' }, { status: 400 })

  const text = [title, description].filter(Boolean).join(' — ')
  if (text.trim()) {
    const apiKey = await getUserOpenAIKey(user.id)
    await embedContactActivity(apiKey, activityId, user.id, text, contactId, dealId)
  }
  return NextResponse.json({ success: true })
}
