import { NextRequest, NextResponse } from 'next/server'
import { getAIForUser, NoApiKeyError } from '@/lib/ai/provider'
import { generateText } from 'ai'
import { requireScope } from '@/lib/auth/requireScope'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, 'products.write')
  if (guard) return guard
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { imageBase64, mimeType } = await request.json()
  if (!imageBase64) return NextResponse.json({ error: 'No image provided' }, { status: 400 })

  try {
    const { model } = await getAIForUser(user.id)

    const { text } = await generateText({
      model,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Extract product information from this image (product label, spec sheet, brochure, or packaging) and return a JSON object:
{
  "name": string,
  "description": string | null,
  "sku": string | null,
  "price": number | null,
  "category": string | null,
  "tags": string[] | null,
  "features": string[] | null
}
Return only valid JSON, no explanation or markdown.`,
            },
            {
              type: 'image',
              image: `data:${mimeType ?? 'image/jpeg'};base64,${imageBase64}`,
            },
          ],
        },
      ],
      maxOutputTokens: 800,
    })

    const jsonMatch = text.match(/\{[\s\S]*\}/)
    const jsonStr = jsonMatch ? jsonMatch[0] : '{}'

    try {
      const product = JSON.parse(jsonStr)
      return NextResponse.json({ product })
    } catch {
      return NextResponse.json({ error: 'Failed to parse product info', raw: text }, { status: 422 })
    }
  } catch (err) {
    if (err instanceof NoApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 402 })
    }
    console.error('Product scan failed:', err)
    return NextResponse.json({ error: 'Failed to scan product' }, { status: 500 })
  }
}
