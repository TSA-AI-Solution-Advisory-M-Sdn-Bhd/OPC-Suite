'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Globe, Receipt, AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import { EInvoiceStatusBadge } from '../components/EInvoiceStatusBadge'
import { COUNTRIES } from '../components/CountrySelector'
import { CsvToolbar } from '@/components/ui/CsvToolbar'

interface TaxInvoice {
  id: string
  invoice_number: string
  invoice_type: string
  invoice_date: string | null
  country_code: string
  tax_type: string
  buyer_name: string | null
  total: number
  total_tax: number
  currency: string | null
  govt_status: string | null
}

interface TaxReturn {
  id: string
  country_code: string
  tax_type: string
  period_start: string
  period_end: string
  filing_status: string | null
  net_tax_payable: number | null
  due_date: string | null
}

interface Props {
  invoices: TaxInvoice[]
  returns: TaxReturn[]
}

const statusCounts = (invoices: TaxInvoice[]) => ({
  draft:     invoices.filter((i) => i.govt_status === 'draft').length,
  pending:   invoices.filter((i) => i.govt_status === 'pending').length,
  valid:     invoices.filter((i) => i.govt_status === 'valid').length,
  invalid:   invoices.filter((i) => i.govt_status === 'invalid' || i.govt_status === 'rejected').length,
})

export function TaxComplianceDashboardView({ invoices, returns }: Props) {
  const router = useRouter()
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL')

  const filtered = selectedCountry === 'ALL'
    ? invoices
    : invoices.filter((i) => i.country_code === selectedCountry)

  const counts = statusCounts(filtered)

  const countryName = (code: string) =>
    COUNTRIES.find((c) => c.code === code)?.name ?? code

  const formatCurrency = (amount: number, currency: string | null) =>
    new Intl.NumberFormat('en-MY', { style: 'currency', currency: currency ?? 'MYR' }).format(amount)

  const kpis = [
    { label: 'Draft',   value: counts.draft,   icon: FileText,      color: 'text-gray-500',  bg: 'bg-gray-50' },
    { label: 'Pending', value: counts.pending,  icon: Clock,         color: 'text-yellow-600', bg: 'bg-yellow-50' },
    { label: 'Valid',   value: counts.valid,    icon: CheckCircle2,  color: 'text-green-600',  bg: 'bg-green-50' },
    { label: 'Issues',  value: counts.invalid,  icon: AlertCircle,   color: 'text-red-600',    bg: 'bg-red-50' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tax Compliance</h1>
          <p className="text-sm text-gray-500 mt-1">e-Invoice, SST/GST/VAT across multiple countries</p>
        </div>
        <div className="flex items-center gap-2">
          <CsvToolbar
            exportFilename="tax-compliance.csv"
            onExport={async () => invoices.map((inv) => ({
              invoice_number: inv.invoice_number,
              invoice_type: inv.invoice_type,
              date: inv.invoice_date,
              buyer: inv.buyer_name ?? '',
              total: inv.total,
              tax: inv.total_tax,
              currency: inv.currency,
              country: inv.country_code,
              status: inv.govt_status,
            }))}
          />
          <button
            onClick={() => router.push('/dashboard/tax-compliance/einvoice/new')}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
          >
            <FileText className="w-4 h-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* Country filter */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-sm text-gray-500 flex items-center gap-1"><Globe className="w-4 h-4" /> Country:</span>
        {[{ code: 'ALL', name: 'All Countries', flag: '🌏', supports_live: false }, ...COUNTRIES].map((c) => (
          <button
            key={c.code}
            onClick={() => setSelectedCountry(c.code)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              selectedCountry === c.code
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            {c.flag && <span>{c.flag}</span>}
            {c.name}
            {'supports_live' in c && c.supports_live && (
              <span className="px-1 py-0.5 text-xs bg-green-100 text-green-700 rounded">Live</span>
            )}
          </button>
        ))}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-3">
            <div className={`p-2.5 rounded-lg ${bg}`}>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{value}</p>
              <p className="text-xs text-gray-500">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Recent invoices */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Recent e-Invoices</h2>
          <button
            onClick={() => router.push('/dashboard/tax-compliance/einvoice')}
            className="text-xs text-indigo-600 hover:underline font-medium"
          >
            View all →
          </button>
        </div>
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-gray-400">
            <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">No invoices yet</p>
            <button
              onClick={() => router.push('/dashboard/tax-compliance/einvoice/new')}
              className="mt-3 text-xs text-indigo-600 hover:underline"
            >
              Create your first e-Invoice
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {filtered.slice(0, 10).map((inv) => (
              <div
                key={inv.id}
                onClick={() => router.push(`/dashboard/tax-compliance/einvoice/${inv.id}`)}
                className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50 cursor-pointer transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-gray-900 truncate">{inv.invoice_number}</p>
                    <span className="text-xs px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded">{countryName(inv.country_code)}</span>
                  </div>
                  <p className="text-xs text-gray-500 truncate">{inv.buyer_name ?? '—'} · {inv.invoice_date}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-gray-900">{formatCurrency(inv.total, inv.currency)}</p>
                  <p className="text-xs text-gray-400">Tax: {formatCurrency(inv.total_tax, inv.currency)}</p>
                </div>
                <EInvoiceStatusBadge status={inv.govt_status} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tax Returns */}
      {returns.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Filing Periods</h2>
            <button
              onClick={() => router.push('/dashboard/tax-compliance/returns')}
              className="text-xs text-indigo-600 hover:underline font-medium"
            >
              View all →
            </button>
          </div>
          <div className="divide-y divide-gray-50">
            {returns.slice(0, 5).map((r) => {
              const isOverdue = r.due_date && new Date(r.due_date) < new Date() && r.filing_status === 'open'
              return (
                <div key={r.id} className="flex items-center gap-4 px-5 py-3.5">
                  <Receipt className="w-4 h-4 text-gray-400 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">
                      {countryName(r.country_code)} {r.tax_type} — {r.period_start} to {r.period_end}
                    </p>
                    {r.due_date && (
                      <p className={`text-xs ${isOverdue ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                        Due: {r.due_date} {isOverdue ? '(OVERDUE)' : ''}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-900">
                      {(r.net_tax_payable ?? 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    r.filing_status === 'accepted' ? 'bg-green-100 text-green-700' :
                    r.filing_status === 'submitted' ? 'bg-blue-100 text-blue-700' :
                    isOverdue ? 'bg-red-100 text-red-700' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {r.filing_status}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
