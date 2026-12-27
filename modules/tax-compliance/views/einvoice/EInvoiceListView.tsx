'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Search, RefreshCw, Plus } from 'lucide-react'
import { EInvoiceStatusBadge } from '../../components/EInvoiceStatusBadge'
import { COUNTRIES } from '../../components/CountrySelector'

interface TaxInvoice {
  id: string
  invoice_number: string
  invoice_type: string
  invoice_date: string | null
  country_code: string
  tax_type: string
  buyer_name: string | null
  seller_name: string | null
  total: number
  total_tax: number
  currency: string | null
  govt_status: string | null
  submitted_at: string | null
}

interface Props {
  invoices: TaxInvoice[]
}

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'draft',     label: 'Draft' },
  { value: 'pending',   label: 'Pending' },
  { value: 'valid',     label: 'Valid' },
  { value: 'invalid',   label: 'Invalid' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected',  label: 'Rejected' },
]

export function EInvoiceListView({ invoices }: Props) {
  const router   = useRouter()
  const [q, setQ] = useState('')
  const [country, setCountry] = useState('')
  const [status, setStatus]   = useState('')
  const [syncing, setSyncing] = useState<string | null>(null)

  const filtered = invoices.filter((inv) => {
    const matchQ       = !q || inv.invoice_number.toLowerCase().includes(q.toLowerCase()) || (inv.buyer_name ?? '').toLowerCase().includes(q.toLowerCase())
    const matchCountry = !country || inv.country_code === country
    const matchStatus  = !status || inv.govt_status === status
    return matchQ && matchCountry && matchStatus
  })

  const handleSyncStatus = async (inv: TaxInvoice, e: React.MouseEvent) => {
    e.stopPropagation()
    if (inv.govt_status === 'draft' || !inv.submitted_at) return
    setSyncing(inv.id)
    try {
      await fetch(`/api/tax-compliance/invoices/${inv.id}/status`, { method: 'POST' })
      router.refresh()
    } finally {
      setSyncing(null)
    }
  }

  const formatCurrency = (amount: number, currency: string | null) =>
    new Intl.NumberFormat('en-MY', { style: 'currency', currency: currency ?? 'MYR' }).format(amount)

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search invoice number or buyer…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
        </div>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
          <option value="">All Countries</option>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.name}</option>)}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
          {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <button
          onClick={() => router.push('/dashboard/tax-compliance/einvoice/new')}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Invoice
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-gray-400">
            <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No invoices found</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3 text-left">Invoice #</th>
                <th className="px-4 py-3 text-left">Country</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Buyer</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Tax</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((inv) => (
                <tr
                  key={inv.id}
                  onClick={() => router.push(`/dashboard/tax-compliance/einvoice/${inv.id}`)}
                  className="hover:bg-gray-50 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 font-medium text-gray-900">{inv.invoice_number}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {COUNTRIES.find((c) => c.code === inv.country_code)?.flag ?? ''} {inv.country_code}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{inv.invoice_date}</td>
                  <td className="px-4 py-3 text-gray-600 truncate max-w-[160px]">{inv.buyer_name ?? '—'}</td>
                  <td className="px-4 py-3 text-right font-medium text-gray-900">
                    {formatCurrency(inv.total, inv.currency)}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-500">
                    {formatCurrency(inv.total_tax, inv.currency)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <EInvoiceStatusBadge status={inv.govt_status} />
                  </td>
                  <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                    {inv.govt_status === 'pending' && (
                      <button
                        onClick={(e) => handleSyncStatus(inv, e)}
                        disabled={syncing === inv.id}
                        className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-lg hover:bg-indigo-50 transition-colors"
                        title="Sync status"
                      >
                        <RefreshCw className={`w-4 h-4 ${syncing === inv.id ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
