import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient } from '@/lib/supabase/admin'
import { chunkAndEmbed } from '@/lib/openai/rag'
import { getUserOpenAIKey } from '@/lib/openai/client'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(req: NextRequest) {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { documentId, text, contactId, leadId, dealId, metadata } = await req.json()

  if (!documentId || !text) {
    return NextResponse.json({ error: 'documentId and text required' }, { status: 400 })
  }

  // Delete existing chunks for this document
  await getAdminClient()
    .from('document_chunks')
    .delete()
    .eq('document_id', documentId)
    .eq('user_id', user.id)

  const apiKey = await getUserOpenAIKey(user.id)
  await chunkAndEmbed(apiKey, user.id, documentId, text, metadata ?? {}, contactId, leadId, dealId)

  // Mark document as embedded
  await getAdminClient()
    .from('documents')
    .update({ embedded: true, embedded_at: new Date().toISOString() })
    .eq('id', documentId)
    .eq('user_id', user.id)

  return NextResponse.json({ success: true })
}
