import { createEmbedding } from './client'
import { getAdminClient } from '@/lib/supabase/admin'

export async function embedContactNote(
  apiKey: string,
  noteId: string,
  userId: string,
  content: string,
  contactId?: string,
  dealId?: string,
  leadId?: string,
  embeddingOptions?: { baseURL?: string; model?: string }
): Promise<void> {
  const db = getAdminClient()
  await db.from('document_chunks').delete().eq('metadata->>note_id', noteId)

  const chunks = chunkText(content, 1000, 200)
  for (let i = 0; i < chunks.length; i++) {
    const embedding = await createEmbedding(apiKey, chunks[i], embeddingOptions)
    await db.from('document_chunks').insert({
      user_id: userId,
      document_id: null,
      contact_id: contactId ?? null,
      lead_id: leadId ?? null,
      deal_id: dealId ?? null,
      chunk_text: chunks[i],
      embedding,
      metadata: { note_id: noteId, source: 'note', chunk_index: i },
      chunk_index: i,
    })
  }
}

export async function embedContactActivity(
  apiKey: string,
  activityId: string,
  userId: string,
  text: string,
  contactId?: string,
  dealId?: string,
  embeddingOptions?: { baseURL?: string; model?: string }
): Promise<void> {
  const db = getAdminClient()
  await db.from('document_chunks').delete().eq('metadata->>activity_id', activityId)

  const chunks = chunkText(text, 1000, 200)
  for (let i = 0; i < chunks.length; i++) {
    const embedding = await createEmbedding(apiKey, chunks[i], embeddingOptions)
    await db.from('document_chunks').insert({
      user_id: userId,
      document_id: null,
      contact_id: contactId ?? null,
      lead_id: null,
      deal_id: dealId ?? null,
      chunk_text: chunks[i],
      embedding,
      metadata: { activity_id: activityId, source: 'activity', chunk_index: i },
      chunk_index: i,
    })
  }
}

export interface RAGResult {
  id: string
  chunk_text: string
  metadata: Record<string, unknown>
  similarity: number
}

export async function chunkAndEmbed(
  apiKey: string,
  userId: string,
  documentId: string,
  text: string,
  metadata: Record<string, unknown> = {},
  contactId?: string,
  leadId?: string,
  dealId?: string,
  embeddingOptions?: { baseURL?: string; model?: string }
): Promise<void> {
  const chunks = chunkText(text, 1000, 200)
  const db = getAdminClient()

  for (let i = 0; i < chunks.length; i++) {
    const embedding = await createEmbedding(apiKey, chunks[i], embeddingOptions)

    await db.from('document_chunks').insert({
      user_id: userId,
      document_id: documentId,
      contact_id: contactId ?? null,
      lead_id: leadId ?? null,
      deal_id: dealId ?? null,
      chunk_text: chunks[i],
      embedding,
      metadata: { ...metadata, chunk_index: i },
      chunk_index: i,
    })
  }
}

function chunkText(text: string, chunkSize = 1000, overlap = 200): string[] {
  const chunks: string[] = []
  let start = 0

  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length)
    chunks.push(text.slice(start, end))
    start += chunkSize - overlap
  }

  return chunks.filter(c => c.trim().length > 50)
}
