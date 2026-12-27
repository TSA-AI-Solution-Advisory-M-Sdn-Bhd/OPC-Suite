import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient } from '@/lib/supabase/admin'
import { embedContactNote, embedContactActivity } from '@/lib/openai/rag'
import { getUserOpenAIKey } from '@/lib/openai/client'
import { requireScope } from '@/lib/auth/requireScope'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, 'contacts.write')
  if (guard) return guard
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { contactId } = await request.json()
  if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

  const db = getAdminClient()

  const { data: contact } = await db.from('contacts').select('id').eq('id', contactId).eq('user_id', user.id).single()
  if (!contact) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const apiKey = await getUserOpenAIKey(user.id)
  let embedded = 0

  const { data: notes } = await db.from('notes').select('id, content, deal_id, lead_id').eq('contact_id', contactId).eq('user_id', user.id)
  for (const note of notes ?? []) {
    if (note.content?.trim()) {
      await embedContactNote(apiKey, note.id, user.id, note.content, contactId, note.deal_id ?? undefined)
      embedded++
    }
  }

  const { data: activities } = await db.from('activities').select('id, title, description, deal_id').eq('contact_id', contactId).eq('user_id', user.id)
  for (const activity of activities ?? []) {
    const text = [activity.title, activity.description].filter(Boolean).join(' — ')
    if (text.trim()) {
      await embedContactActivity(apiKey, activity.id, user.id, text, contactId, activity.deal_id ?? undefined)
      embedded++
    }
  }

  return NextResponse.json({ success: true, embedded })
}
