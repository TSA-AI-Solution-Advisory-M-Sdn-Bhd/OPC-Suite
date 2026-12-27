import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { TaxReturnsView } from '@/modules/tax-compliance/views/returns/TaxReturnsView'
import { requireModule } from "@/lib/moduleGuard";

export default async function TaxReturnsPage() {
  await requireModule("tax_compliance");
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: returns } = await supabase
    .from('tax_returns')
    .select('*')
    .eq('user_id', user.id)
    .order('period_start', { ascending: false })

  return <TaxReturnsView returns={returns ?? []} />
}
