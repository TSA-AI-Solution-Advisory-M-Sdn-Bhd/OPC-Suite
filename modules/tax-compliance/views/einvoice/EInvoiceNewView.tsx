'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { CountrySelector } from '../../components/CountrySelector'

interface LineItem {
  description: string
  qty: number
  unit_price: number
  tax_rate: number
  tax_amount: number
  subtotal: number
  total: number
}

const TAX_TYPES: Record<string, string> = {
  MY: 'SST',
  SG: 'GST',
  ID: 'PPN',
  TH: 'VAT',
}

const DEFAULT_TAX_RATES: Record<string, number> = {
  MY: 8,
  SG: 9,
  ID: 11,
  TH: 7,
}

const DEFAULT_CURRENCIES: Record<string, string> = {
  MY: 'MYR',
  SG: 'SGD',
  ID: 'IDR',
  TH: 'THB',
}

function emptyLine(): LineItem {
  return { description: '', qty: 1, unit_price: 0, tax_rate: 0, tax_amount: 0, subtotal: 0, total: 0 }
}

export function EInvoiceNewView() {
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [country, setCountry]         = useState('MY')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0])
  const [invoiceType, setInvoiceType] = useState<'invoice' | 'credit_note'>('invoice')
  const [sellerName, setSellerName]   = useState('')
  const [sellerTin, setSellerTin]     = useState('')
  const [buyerName, setBuyerName]     = useState('')
  const [buyerTin, setBuyerTin]       = useState('')
  const [buyerEmail, setBuyerEmail]   = useState('')
  const [notes, setNotes]             = useState('')
  const [projectId, setProjectId]     = useState('')
  const [serviceJobId, setServiceJobId] = useState('')
  const [projects, setProjects]       = useState<{ id: string; project_number: string; title: string }[]>([])
  const [serviceJobs, setServiceJobs] = useState<{ id: string; title: string }[]>([])
  const [lines, setLines]             = useState<LineItem[]>([emptyLine()])

  useEffect(() => {
    async function fetchLinked() {
      const [pRes, sjRes] = await Promise.all([
        fetch('/api/projects?status=active,planning'),
        fetch('/api/service-jobs?status=draft,in_progress,scheduled'),
      ])
      if (pRes.ok) { const d = await pRes.json(); setProjects(d ?? []) }
      if (sjRes.ok) { const d = await sjRes.json(); setServiceJobs(d.jobs ?? []) }
    }
    fetchLinked()
  }, [])

  const taxType  = TAX_TYPES[country]  ?? 'VAT'
  const currency = DEFAULT_CURRENCIES[country] ?? 'USD'

  const recalcLine = (line: LineItem): LineItem => {
    const subtotal   = line.qty * line.unit_price
    const tax_amount = parseFloat(((subtotal * line.tax_rate) / 100).toFixed(2))
    return { ...line, subtotal, tax_amount, total: subtotal + tax_amount }
  }

  const updateLine = (i: number, field: keyof LineItem, value: string | number) => {
    setLines((prev) => {
      const updated = [...prev]
      updated[i] = recalcLine({ ...updated[i], [field]: field === 'description' ? value : Number(value) })
      return updated
    })
  }

  const addLine    = () => setLines((prev) => [...prev, { ...emptyLine(), tax_rate: DEFAULT_TAX_RATES[country] ?? 0 }])
  const removeLine = (i: number) => setLines((prev) => prev.filter((_, idx) => idx !== i))

  const subtotal       = lines.reduce((s, l) => s + l.subtotal, 0)
  const total_tax      = lines.reduce((s, l) => s + l.tax_amount, 0)
  const total          = lines.reduce((s, l) => s + l.total, 0)

  const fmt = (n: number) => new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2 }).format(n)

  const handleSubmit = async (e: React.FormEvent, submitNow = false) => {
    e.preventDefault()
    if (!invoiceNumber) return setError('Invoice number is required')
    setSubmitting(true)
    setError(null)

    const payload = {
      country_code: country,
      tax_type: taxType,
      invoice_type: invoiceType,
      invoice_number: invoiceNumber,
      invoice_date: invoiceDate,
      currency,
      seller_name: sellerName || null,
      seller_tin: sellerTin || null,
      buyer_name: buyerName || null,
      buyer_tin: buyerTin || null,
      buyer_email: buyerEmail || null,
      notes: notes || null,
      source_type: serviceJobId ? 'service_job' : 'manual',
      source_id: serviceJobId || null,
      project_id: projectId || null,
      service_job_id: serviceJobId || null,
      subtotal,
      total_tax,
      total,
      total_discount: 0,
      lines: lines.map((l) => ({
        description: l.description,
        qty: l.qty,
        unit_price: l.unit_price,
        tax_rate: l.tax_rate,
        tax_amount: l.tax_amount,
        subtotal: l.subtotal,
        total: l.total,
      })),
    }

    try {
      const res = await fetch('/api/tax-compliance/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }

      if (submitNow) {
        await fetch(`/api/tax-compliance/invoices/${data.id}/submit`, { method: 'POST' })
      }

      router.push(`/dashboard/tax-compliance/einvoice/${data.id}`)
    } catch (err) {
      setError(String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="space-y-6" onSubmit={(e) => handleSubmit(e, false)}>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => router.back()} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <ArrowLeft className="w-5 h-5 text-gray-500" />
        </button>
        <h1 className="text-xl font-bold text-gray-900">New e-Invoice</h1>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
      )}

      {/* Country + Type */}
      <div className="bg-white border border-gray-100 rounded-xl p-5 space-y-4">
        <h2 className="font-semibold text-gray-900">Country & Type</h2>
        <CountrySelector value={country} onChange={setCountry} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Invoice Type</label>
            <select
              value={invoiceType}
              onChange={(e) => setInvoiceType(e.target.value as 'invoice' | 'credit_note')}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <option value="invoice">Invoice</option>
              <option value="credit_note">Credit Note</option>
              <option value="debit_note">Debit Note</option>
              <option value="self_billed">Self-Billed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Invoice Number *</label>
            <input
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              required
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
              placeholder="INV-2026-001"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Invoice Date *</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              required
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>
        </div>
      </div>

      {/* Parties */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-100 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Seller</h2>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Business Name</label>
            <input value={sellerName} onChange={(e) => setSellerName(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300" placeholder="My Company Sdn Bhd" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">TIN</label>
            <input value={sellerTin} onChange={(e) => setSellerTin(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300" placeholder="C1234567890" />
          </div>
        </div>
        <div className="bg-white border border-gray-100 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Buyer</h2>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Business Name</label>
            <input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300" placeholder="Customer Sdn Bhd" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">TIN</label>
              <input value={buyerTin} onChange={(e) => setBuyerTin(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Email</label>
              <input type="email" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="bg-white border border-gray-100 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Line Items</h2>
          <button type="button" onClick={addLine} className="flex items-center gap-1.5 text-sm text-indigo-600 hover:text-indigo-800 font-medium">
            <Plus className="w-4 h-4" /> Add Line
          </button>
        </div>
        <div className="p-4 space-y-3">
          {lines.map((line, i) => (
            <div
              key={i}
              className="rounded-lg border border-gray-100 bg-gray-50/40 p-3 md:p-0 md:bg-transparent md:border-0 md:rounded-none
                         grid grid-cols-1 md:grid-cols-12 gap-2 md:items-center"
            >
              <div className="md:col-span-4">
                <label className="text-[11px] font-medium text-gray-500 md:hidden">Description</label>
                <input
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  placeholder="Description"
                  value={line.description}
                  onChange={(e) => updateLine(i, 'description', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 md:contents">
                <div className="md:col-span-2">
                  <label className="text-[11px] font-medium text-gray-500 md:hidden">Qty</label>
                  <input type="number" min="0.01" step="0.01" className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300 text-right" placeholder="Qty" value={line.qty} onChange={(e) => updateLine(i, 'qty', e.target.value)} />
                </div>
                <div className="md:col-span-2">
                  <label className="text-[11px] font-medium text-gray-500 md:hidden">Unit price</label>
                  <input type="number" min="0" step="0.01" className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300 text-right" placeholder="Unit price" value={line.unit_price} onChange={(e) => updateLine(i, 'unit_price', e.target.value)} />
                </div>
                <div className="md:col-span-1">
                  <label className="text-[11px] font-medium text-gray-500 md:hidden">Tax %</label>
                  <input type="number" min="0" max="100" step="0.01" className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300 text-right" placeholder="Tax%" value={line.tax_rate} onChange={(e) => updateLine(i, 'tax_rate', e.target.value)} />
                </div>
              </div>
              <div className="flex items-center justify-between md:col-span-3 md:justify-end md:gap-2">
                <span className="text-[11px] font-medium text-gray-500 md:hidden">Total</span>
                <div className="text-sm text-right text-gray-700 font-medium md:flex-1 md:pr-2">{currency} {fmt(line.total)}</div>
                {lines.length > 1 && (
                  <button type="button" onClick={() => removeLine(i)} className="p-1 text-gray-400 hover:text-red-500 transition-colors" aria-label="Remove line">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="px-5 py-4 border-t border-gray-100 text-sm space-y-1 text-right">
          <p className="text-gray-500">Subtotal: {currency} {fmt(subtotal)}</p>
          <p className="text-gray-500">{taxType} Tax: {currency} {fmt(total_tax)}</p>
          <p className="font-bold text-gray-900 text-base">Total: {currency} {fmt(total)}</p>
        </div>
      </div>

      {/* Linked Project / Service Job */}
      {(projects.length > 0 || serviceJobs.length > 0) && (
        <div className="bg-white border border-gray-100 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Link To (optional)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {projects.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Project</label>
                <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300">
                  <option value="">None</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.project_number} — {p.title}</option>
                  ))}
                </select>
              </div>
            )}
            {serviceJobs.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Service Job</label>
                <select value={serviceJobId} onChange={(e) => setServiceJobId(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300">
                  <option value="">None</option>
                  {serviceJobs.map((sj) => (
                    <option key={sj.id} value={sj.id}>{sj.title}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Notes */}
      <div className="bg-white border border-gray-100 rounded-xl p-5">
        <label className="block text-xs font-medium text-gray-500 mb-1">Notes</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none" />
      </div>

      {/* Actions */}
      <div className="flex gap-3 justify-end">
        <button type="button" onClick={() => router.back()} className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 bg-gray-700 text-white rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50 transition-colors"
        >
          Save as Draft
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={(e) => handleSubmit(e, true)}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          Save & Submit
        </button>
      </div>
    </form>
  )
}
