import OpenAI from 'openai'
import { getAdminClient } from '@/lib/supabase/admin'
import { decryptApiKey } from '@/lib/crypto/encrypt'
import { PROVIDER_INFO, type AIProviderName } from '@/lib/ai/models'

export const MODELS = {
  chat: 'gpt-4.1',
  embedding: 'text-embedding-3-large',
} as const

export interface UserAIConfig {
  apiKey: string
  provider: AIProviderName
  embeddingModel: string
  baseURL: string
  supportsEmbedding: boolean
}

export async function getUserAIConfig(userId: string): Promise<UserAIConfig> {
  const db = getAdminClient()
  const { data } = await db
    .from('user_profiles')
    .select('ai_provider, ai_api_key_encrypted')
    .eq('id', userId)
    .single()

  const provider = (data?.ai_provider as AIProviderName) || 'openai'

  if (!data?.ai_api_key_encrypted) {
    throw new Error('No AI API key configured. Please add your key in Settings → AI.')
  }

  const apiKey = decryptApiKey(data.ai_api_key_encrypted)
  const meta = PROVIDER_INFO[provider]

  return {
    apiKey,
    provider,
    embeddingModel: meta.embeddingModel || MODELS.embedding,
    baseURL: meta.baseURL,
    supportsEmbedding: meta.supportsEmbedding,
  }
}

export async function getUserOpenAIKey(userId: string): Promise<string> {
  const config = await getUserAIConfig(userId)
  return config.apiKey
}

export function getOpenAIClient(apiKey: string, baseURL?: string): OpenAI {
  return new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) })
}

export async function createEmbedding(apiKey: string, text: string, options?: { baseURL?: string; model?: string }): Promise<number[]> {
  const client = getOpenAIClient(apiKey, options?.baseURL)
  const response = await client.embeddings.create({
    model: options?.model ?? MODELS.embedding,
    input: text,
  })
  return response.data[0].embedding
}
