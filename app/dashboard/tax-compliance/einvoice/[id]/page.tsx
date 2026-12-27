import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { EInvoiceDetailView } from '@/modules/tax-compliance/views/einvoice/EInvoiceDetailView'
import { requireModule } from "@/lib/moduleGuard";

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EInvoiceDetailPage({ params }: PageProps) {
  await requireModule("tax_compliance");
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { id } = await params

  const { data: invoice } = await supabase
    .from('tax_invoices')
    .select('*, tax_invoice_lines(*)')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!invoice) notFound()

  return <EInvoiceDetailView invoice={invoice as Parameters<typeof EInvoiceDetailView>[0]['invoice']} />
}
