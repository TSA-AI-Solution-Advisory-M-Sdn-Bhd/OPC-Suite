'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Send, RefreshCw, XCircle, ExternalLink, Trash2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { EInvoiceStatusBadge } from '../../components/EInvoiceStatusBadge'

interface TaxInvoiceLine {
  id: string
  line_number: number
  description: string
  qty: number
  unit_price: number
  tax_rate: number
  tax_amount: number
  subtotal: number
  total: number
}

interface TaxInvoice {
  id: string
  invoice_number: string
  invoice_type: string
  invoice_date: string
  due_date: string | null
  country_code: string
  tax_type: string
  currency: string
  seller_name: string | null
  seller_tin: string | null
  buyer_name: string | null
  buyer_tin: string | null
  buyer_email: string | null
  subtotal: number
  total_discount: number
  total_tax: number
  total: number
  govt_status: 'draft' | 'pending' | 'valid' | 'invalid' | 'cancelled' | 'rejected'
  govt_uuid: string | null
  govt_long_id: string | null
  govt_submission_url: string | null
  govt_validation_message: string | null
  submitted_at: string | null
  validated_at: string | null
  notes: string | null
  tax_invoice_lines: TaxInvoiceLine[]
}

interface Props {
  invoice: TaxInvoice
}

export function EInvoiceDetailView({ invoice }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState<'submit' | 'sync' | 'cancel' | 'delete' | null>(null)
  const [error, setError]     = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Only a draft may be deleted — once it has been sent to the government
  // portal the record has to be cancelled through the portal instead.
  const handleDelete = async () => {
    setLoading('delete')
    setError(null)
    try {
      const res = await fetch(`/api/tax-compliance/invoices/${invoice.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setError(data?.error ?? 'Delete failed')
        setLoading(null)
        return
      }
      setConfirmDelete(false)
      router.push('/dashboard/tax-compliance/einvoice')
      router.refresh()
    } catch (e) {
      setError(String(e))
      setLoading(null)
    }
  }

  const fmt = (n: number) => new Intl.NumberFormat('en-MY', { style: 'currency', currency: invoice.currency }).format(n)

  const handleSubmit = async () => {
    setLoading('submit')
    setError(null)
    try {
      const res = await fetch(`/api/tax-compliance/invoices/${invoice.id}/submit`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) setError(data.error ?? 'Submission failed')
      router.refresh()
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(null)
    }
  }

  const handleSync = async () => {
    setLoading('sync')
    setError(null)
    try {
      const res = await fetch(`/api/tax-compliance/invoices/${invoice.id}/status`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) setError(data.error ?? 'Sync failed')
      router.refresh()
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(null)
    }
  }

  const handleCancel = async () => {
    if (!confirm('Cancel this e-Invoice with the tax authority?')) return
    setLoading('cancel')
    setError(null)
    try {
      const res = await fetch(`/api/tax-compliance/invoices/${invoice.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Cancelled by user' }),
      })
      const data = await res.json()
      if (!res.ok) setError(data.error ?? 'Cancel failed')
      router.refresh()
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-gray-900">{invoice.invoice_number}</h1>
              <EInvoiceStatusBadge status={invoice.govt_status} size="md" />
            </div>
            <p className="text-sm text-gray-500 mt-0.5">{invoice.invoice_type} · {invoice.country_code} {invoice.tax_type} · {invoice.invoice_date}</p>
          </div>
        </div>

        <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (loading !== 'delete') setConfirmDelete(open) }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this draft e-Invoice?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes invoice{' '}
                <span className="font-medium text-slate-800">{invoice.invoice_number}</span>.
                Only drafts can be deleted — once an invoice has been submitted to the
                {' '}{invoice.country_code} portal it must be cancelled there instead.
                This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={loading === 'delete'}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => { e.preventDefault(); handleDelete() }}
                disabled={loading === 'delete'}
                className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              >
                {loading === 'delete' ? 'Deleting…' : 'Delete invoice'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <div className="flex gap-2">
          {invoice.govt_status === 'draft' && (
            <button
              onClick={handleSubmit}
              disabled={!!loading}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {loading === 'submit' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit to {invoice.country_code}
            </button>
          )}
          {invoice.govt_status === 'pending' && (
            <button
              onClick={handleSync}
              disabled={!!loading}
              className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading === 'sync' ? 'animate-spin' : ''}`} />
              Sync Status
            </button>
          )}
          {invoice.govt_status === 'valid' && (
            <button
              onClick={handleCancel}
              disabled={!!loading}
              className="flex items-center gap-2 px-4 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-medium hover:bg-red-50 disabled:opacity-50 transition-colors"
            >
              <XCircle className="w-4 h-4" />
              Cancel Invoice
            </button>
          )}
          {invoice.govt_status === 'draft' && (
            <button
              onClick={() => setConfirmDelete(true)}
              disabled={!!loading}
              className="flex items-center gap-2 px-4 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-medium hover:bg-red-50 disabled:opacity-50 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
          {invoice.govt_submission_url && (
            <a
              href={invoice.govt_submission_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              View on Portal
            </a>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
      )}

      {/* Govt info */}
      {invoice.govt_uuid && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-1">
          <p className="text-sm font-medium text-green-800">Submission Reference</p>
          <p className="text-xs text-green-700 font-mono">UUID: {invoice.govt_uuid}</p>
          {invoice.govt_long_id && <p className="text-xs text-green-700 font-mono">Long ID: {invoice.govt_long_id}</p>}
          {invoice.validated_at && <p className="text-xs text-green-600">Validated: {new Date(invoice.validated_at).toLocaleString()}</p>}
        </div>
      )}

      {invoice.govt_validation_message && invoice.govt_status !== 'valid' && (
        <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800">
          <p className="font-medium mb-1">Validation Message</p>
          <pre className="text-xs overflow-auto">{invoice.govt_validation_message}</pre>
        </div>
      )}

      {/* Parties */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-100 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">Seller</h3>
          <p className="font-semibold text-gray-900">{invoice.seller_name ?? '—'}</p>
          {invoice.seller_tin && <p className="text-sm text-gray-500 mt-1">TIN: {invoice.seller_tin}</p>}
        </div>
        <div className="bg-white border border-gray-100 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-3">Buyer</h3>
          <p className="font-semibold text-gray-900">{invoice.buyer_name ?? '—'}</p>
          {invoice.buyer_tin   && <p className="text-sm text-gray-500 mt-1">TIN: {invoice.buyer_tin}</p>}
          {invoice.buyer_email && <p className="text-sm text-gray-500">Email: {invoice.buyer_email}</p>}
        </div>
      </div>

      {/* Lines */}
      <div className="bg-white border border-gray-100 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">Line Items</h3>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
            <tr>
              <th className="px-4 py-3 text-left">#</th>
              <th className="px-4 py-3 text-left">Description</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Unit Price</th>
              <th className="px-4 py-3 text-right">Tax %</th>
              <th className="px-4 py-3 text-right">Tax Amt</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {invoice.tax_invoice_lines.map((line) => (
              <tr key={line.id}>
                <td className="px-4 py-3 text-gray-500">{line.line_number}</td>
                <td className="px-4 py-3 text-gray-900">{line.description}</td>
                <td className="px-4 py-3 text-right text-gray-600">{line.qty}</td>
                <td className="px-4 py-3 text-right text-gray-600">{fmt(line.unit_price)}</td>
                <td className="px-4 py-3 text-right text-gray-600">{line.tax_rate}%</td>
                <td className="px-4 py-3 text-right text-gray-600">{fmt(line.tax_amount)}</td>
                <td className="px-4 py-3 text-right font-medium text-gray-900">{fmt(line.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {/* Totals */}
        <div className="px-5 py-4 border-t border-gray-100 space-y-2">
          <div className="flex justify-between text-sm text-gray-500">
            <span>Subtotal</span><span>{fmt(invoice.subtotal)}</span>
          </div>
          {invoice.total_discount > 0 && (
            <div className="flex justify-between text-sm text-gray-500">
              <span>Discount</span><span>-{fmt(invoice.total_discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm text-gray-500">
            <span>Tax ({invoice.tax_type})</span><span>{fmt(invoice.total_tax)}</span>
          </div>
          <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-gray-100">
            <span>Total</span><span>{fmt(invoice.total)}</span>
          </div>
        </div>
      </div>

      {invoice.notes && (
        <div className="bg-white border border-gray-100 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Notes</h3>
          <p className="text-sm text-gray-700">{invoice.notes}</p>
        </div>
      )}
    </div>
  )
}
