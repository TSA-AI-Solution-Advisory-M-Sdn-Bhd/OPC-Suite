import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EInvoiceNewView } from '@/modules/tax-compliance/views/einvoice/EInvoiceNewView'
import { requireModule } from "@/lib/moduleGuard";

export default async function EInvoiceNewPage() {
  await requireModule("tax_compliance");
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return <EInvoiceNewView />
}
