import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function POST(req: NextRequest) {
  const { user } = await getAuthUser()
  if (!user) return unauthorized()

  const formData = await req.formData()
  const file = formData.get('file') as File

  if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 })

  let text = ''

  try {
    if (file.type === 'application/pdf') {
      // eslint-disable-next-line
      const pdfParse = require('pdf-parse')
      const buffer = Buffer.from(await file.arrayBuffer())
      const data = await pdfParse(buffer)
      text = data.text
    } else if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      const mammoth = await import('mammoth')
      const buffer = Buffer.from(await file.arrayBuffer())
      const result = await mammoth.extractRawText({ buffer })
      text = result.value
    } else {
      text = await file.text()
    }
  } catch (err) {
    console.error('Text extraction error:', err)
    text = await file.text().catch(() => '')
  }

  return NextResponse.json({ text: text.slice(0, 100_000) }) // Limit to 100K chars
}
