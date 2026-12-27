'use client'

type GovtStatus = 'draft' | 'pending' | 'valid' | 'invalid' | 'cancelled' | 'rejected'

const config: Record<GovtStatus, { label: string; classes: string }> = {
  draft:     { label: 'Draft',     classes: 'bg-gray-100 text-gray-600' },
  pending:   { label: 'Pending',   classes: 'bg-yellow-100 text-yellow-700' },
  valid:     { label: 'Valid',     classes: 'bg-green-100 text-green-700' },
  invalid:   { label: 'Invalid',   classes: 'bg-red-100 text-red-700' },
  cancelled: { label: 'Cancelled', classes: 'bg-slate-100 text-slate-600' },
  rejected:  { label: 'Rejected',  classes: 'bg-red-100 text-red-700' },
}

interface Props {
  status: GovtStatus | string | null | undefined
  size?: 'sm' | 'md'
}

export function EInvoiceStatusBadge({ status, size = 'sm' }: Props) {
  const key = (status ?? 'draft') as GovtStatus
  const { label, classes } = config[key] ?? config.draft
  const padding = size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'
  return (
    <span className={`inline-flex items-center rounded-full font-medium ${padding} ${classes}`}>
      {label}
    </span>
  )
}
