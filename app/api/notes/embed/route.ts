import { NextRequest, NextResponse } from 'next/server'
import { embedContactNote } from '@/lib/openai/rag'
import { getUserOpenAIKey } from '@/lib/openai/client'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(request: NextRequest) {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { noteId, content, contactId, dealId, leadId } = await request.json()
  if (!noteId || !content) return NextResponse.json({ error: 'noteId and content required' }, { status: 400 })

  const apiKey = await getUserOpenAIKey(user.id)
  await embedContactNote(apiKey, noteId, user.id, content, contactId, dealId, leadId)
  return NextResponse.json({ success: true })
}
