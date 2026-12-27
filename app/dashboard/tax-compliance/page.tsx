import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { TaxComplianceDashboardView } from '@/modules/tax-compliance/views/TaxComplianceDashboardView'
import { requireModule } from "@/lib/moduleGuard";

export default async function TaxCompliancePage() {
  await requireModule("tax_compliance");
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: invoices }, { data: returns }] = await Promise.all([
    supabase
      .from('tax_invoices')
      .select('id, invoice_number, invoice_type, invoice_date, country_code, tax_type, buyer_name, total, total_tax, currency, govt_status')
      .eq('user_id', user.id)
      .order('invoice_date', { ascending: false })
      .limit(50),
    supabase
      .from('tax_returns')
      .select('id, country_code, tax_type, period_start, period_end, filing_status, net_tax_payable, due_date')
      .eq('user_id', user.id)
      .order('period_start', { ascending: false })
      .limit(10),
  ])

  return (
    <TaxComplianceDashboardView
      invoices={invoices ?? []}
      returns={returns ?? []}
    />
  )
}
