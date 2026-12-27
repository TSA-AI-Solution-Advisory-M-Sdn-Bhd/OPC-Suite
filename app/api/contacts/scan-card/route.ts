import { NextRequest, NextResponse } from 'next/server'
import { getAIForUser, NoApiKeyError } from '@/lib/ai/provider'
import { extractBusinessCard } from '@/lib/ocr/vision'
import { requireScope } from '@/lib/auth/requireScope'
import { getBase64SizeBytes, MAX_BASE64_IMAGE_BYTES } from '@/lib/utils/base64'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, 'contacts.write')
  if (guard) return guard
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const { imageBase64, mimeType } = await request.json()
  if (!imageBase64) return NextResponse.json({ error: 'No image provided' }, { status: 400 })

  const rawSize = getBase64SizeBytes(imageBase64)
  if (rawSize > MAX_BASE64_IMAGE_BYTES) {
    const mb = (rawSize / 1024 / 1024).toFixed(1)
    const maxMb = (MAX_BASE64_IMAGE_BYTES / 1024 / 1024).toFixed(0)
    return NextResponse.json(
      { error: `Image is ${mb} MB — please use a photo under ${maxMb} MB.` },
      { status: 413 }
    )
  }

  try {
    const { model } = await getAIForUser(user.id)
    const dataUrl = `data:${mimeType ?? 'image/jpeg'};base64,${imageBase64}`
    const { data: contact } = await extractBusinessCard(dataUrl, model)

    // extractBusinessCard returns `{}` when the model output can't be parsed
    // as JSON — surface that as 422 so the client can show a useful toast.
    if (!contact || Object.keys(contact).length === 0) {
      return NextResponse.json({ error: 'Failed to parse business card' }, { status: 422 })
    }

    return NextResponse.json({ contact })
  } catch (err) {
    if (err instanceof NoApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 402 })
    }
    console.error('Scan card failed:', err)
    return NextResponse.json({ error: 'Failed to scan business card' }, { status: 500 })
  }
}
