'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Receipt, RefreshCw, AlertTriangle } from 'lucide-react'
import { COUNTRIES } from '../../components/CountrySelector'

// Some columns are nullable in the DB schema; we widen the interface to match
// what `tax_returns.select('*')` actually returns so the server page can pass
// the raw rows in without manual casting.
interface TaxReturn {
  id: string
  country_code: string
  tax_type: string
  period_start: string
  period_end: string
  filing_status: string | null
  total_output_tax: number | null
  total_input_tax: number | null
  net_tax_payable: number | null
  invoice_count: number | null
  due_date: string | null
  filed_at: string | null
}

interface Props {
  returns: TaxReturn[]
}

const STATUS_CONFIG: Record<string, { label: string; classes: string }> = {
  open:      { label: 'Open',      classes: 'bg-gray-100 text-gray-600' },
  ready:     { label: 'Ready',     classes: 'bg-blue-100 text-blue-700' },
  submitted: { label: 'Submitted', classes: 'bg-yellow-100 text-yellow-700' },
  accepted:  { label: 'Accepted',  classes: 'bg-green-100 text-green-700' },
  overdue:   { label: 'Overdue',   classes: 'bg-red-100 text-red-700' },
}

export function TaxReturnsView({ returns }: Props) {
  const router = useRouter()
  const [computing, setComputing] = useState<string | null>(null)
  const [country, setCountry]     = useState('')
  const [year, setYear]           = useState(String(new Date().getFullYear()))

  const filtered = returns.filter((r) => {
    const matchCountry = !country || r.country_code === country
    const matchYear    = !year || r.period_start.startsWith(year)
    return matchCountry && matchYear
  })

  const handleCompute = async (r: TaxReturn) => {
    setComputing(r.id)
    try {
      await fetch('/api/tax-compliance/returns', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          country_code: r.country_code,
          tax_type:     r.tax_type,
          period_start: r.period_start,
          period_end:   r.period_end,
        }),
      })
      router.refresh()
    } finally {
      setComputing(null)
    }
  }

  const fmt = (n: number) => n.toLocaleString('en-MY', { minimumFractionDigits: 2 })

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">Tax Returns & Filing Periods</h1>
      </div>

      <div className="flex flex-wrap gap-3">
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
          <option value="">All Countries</option>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.name}</option>)}
        </select>
        <select
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
          {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={String(y)}>{y}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center text-gray-400 bg-white rounded-xl border border-gray-100">
          <Receipt className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No filing periods found</p>
          <p className="text-xs mt-1 text-gray-400">Filing periods are created automatically from submitted invoices</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3 text-left">Period</th>
                <th className="px-4 py-3 text-left">Country / Tax</th>
                <th className="px-4 py-3 text-right">Output Tax</th>
                <th className="px-4 py-3 text-right">Input Tax</th>
                <th className="px-4 py-3 text-right">Net Payable</th>
                <th className="px-4 py-3 text-center">Invoices</th>
                <th className="px-4 py-3 text-left">Due Date</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((r) => {
                const isOverdue = r.due_date && new Date(r.due_date) < new Date() && r.filing_status === 'open'
                const { label, classes } = STATUS_CONFIG[isOverdue ? 'overdue' : (r.filing_status ?? 'open')] ?? STATUS_CONFIG.open
                return (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 text-gray-900 font-medium">
                      {r.period_start} — {r.period_end}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {COUNTRIES.find((c) => c.code === r.country_code)?.flag} {r.country_code} · {r.tax_type}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-700">{fmt(r.total_output_tax ?? 0)}</td>
                    <td className="px-4 py-3 text-right text-gray-700">{fmt(r.total_input_tax ?? 0)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900">{fmt(r.net_tax_payable ?? 0)}</td>
                    <td className="px-4 py-3 text-center text-gray-600">{r.invoice_count ?? 0}</td>
                    <td className="px-4 py-3">
                      {r.due_date && (
                        <span className={isOverdue ? 'text-red-600 font-medium flex items-center gap-1' : 'text-gray-600'}>
                          {isOverdue && <AlertTriangle className="w-3.5 h-3.5" />}
                          {r.due_date}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${classes}`}>{label}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => handleCompute(r)}
                        disabled={computing === r.id}
                        title="Recompute from invoices"
                        className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-lg hover:bg-indigo-50 transition-colors"
                      >
                        <RefreshCw className={`w-4 h-4 ${computing === r.id ? 'animate-spin' : ''}`} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
