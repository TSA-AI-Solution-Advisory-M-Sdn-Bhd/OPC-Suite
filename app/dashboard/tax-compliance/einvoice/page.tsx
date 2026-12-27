import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EInvoiceListView } from '@/modules/tax-compliance/views/einvoice/EInvoiceListView'
import { requireModule } from "@/lib/moduleGuard";

export default async function EInvoiceListPage() {
  await requireModule("tax_compliance");
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: invoices } = await supabase
    .from('tax_invoices')
    .select('id, invoice_number, invoice_type, invoice_date, country_code, tax_type, buyer_name, seller_name, total, total_tax, currency, govt_status, submitted_at')
    .eq('user_id', user.id)
    .order('invoice_date', { ascending: false })

  return <EInvoiceListView invoices={invoices ?? []} />
}
