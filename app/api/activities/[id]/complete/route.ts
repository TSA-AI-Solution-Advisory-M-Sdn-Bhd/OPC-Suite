import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

/**
 * Mark an activity complete.
 *
 * Two callers with different expectations share this endpoint:
 *   - The dashboard's inline "done" button, a plain HTML form POST that wants
 *     a 303 back to the activities list.
 *   - API clients (the MCP `complete_activity` tool, scripts) that want JSON.
 *
 * We content-negotiate on the Authorization header and `Accept`. Previously
 * every caller got the redirect, so MCP clients followed it and received the
 * rendered Next.js page as their "result" — and unauthenticated calls returned
 * the login page's HTML instead of a 401.
 */
function wantsJson(request: NextRequest): boolean {
  const accept = request.headers.get('accept') ?? ''
  if (accept.includes('application/json')) return true
  // Bearer-token callers are never browsers.
  if ((request.headers.get('authorization') ?? '').toLowerCase().startsWith('bearer ')) return true
  // Form posts announce themselves; anything else defaults to JSON.
  const contentType = request.headers.get('content-type') ?? ''
  return !contentType.includes('form')
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const json = wantsJson(request)

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return json
      ? NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      : Response.redirect(new URL('/login', request.url))
  }

  const { data, error } = await supabase
    .from('activities')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .maybeSingle()

  if (error) {
    return json
      ? NextResponse.json({ error: error.message }, { status: 500 })
      : Response.redirect(new URL('/dashboard/activities', request.url), 303)
  }

  if (!data) {
    return json
      ? NextResponse.json({ error: 'Activity not found' }, { status: 404 })
      : Response.redirect(new URL('/dashboard/activities', request.url), 303)
  }

  return json
    ? NextResponse.json(data)
    : Response.redirect(new URL('/dashboard/activities', request.url), 303)
}
