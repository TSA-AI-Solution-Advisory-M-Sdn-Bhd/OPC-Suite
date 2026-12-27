import { createClient } from '@supabase/supabase-js'

/**
 * Creates a Supabase admin client with the service role key.
 * Called inside request handlers (not at module level) to avoid
 * build-time errors when env vars are not yet available.
 */
export function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""
  )
}
