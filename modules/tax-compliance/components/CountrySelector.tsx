'use client'

export interface CountryOption {
  code: string
  name: string
  flag: string
  supports_live: boolean
  tax_type: string
}

const COUNTRIES: CountryOption[] = [
  { code: 'MY', name: 'Malaysia',       flag: '🇲🇾', supports_live: true,  tax_type: 'SST / e-Invoice' },
  { code: 'SG', name: 'Singapore',      flag: '🇸🇬', supports_live: false, tax_type: 'GST' },
  { code: 'ID', name: 'Indonesia',      flag: '🇮🇩', supports_live: false, tax_type: 'PPN / Faktur Pajak' },
  { code: 'TH', name: 'Thailand',       flag: '🇹🇭', supports_live: false, tax_type: 'VAT' },
  { code: 'US', name: 'United States',  flag: '🇺🇸', supports_live: false, tax_type: 'Sales Tax / 1099' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', supports_live: false, tax_type: 'VAT / MTD' },
  { code: 'AU', name: 'Australia',      flag: '🇦🇺', supports_live: false, tax_type: 'GST / BAS' },
  { code: 'IN', name: 'India',          flag: '🇮🇳', supports_live: false, tax_type: 'GST / e-Invoice' },
  { code: 'DE', name: 'Germany',        flag: '🇩🇪', supports_live: false, tax_type: 'USt / MwSt' },
  { code: 'JP', name: 'Japan',          flag: '🇯🇵', supports_live: false, tax_type: '消費税 / インボイス' },
  { code: 'AE', name: 'UAE',            flag: '🇦🇪', supports_live: false, tax_type: 'VAT' },
  { code: 'SA', name: 'Saudi Arabia',   flag: '🇸🇦', supports_live: false, tax_type: 'VAT / ZATCA' },
  { code: 'PH', name: 'Philippines',    flag: '🇵🇭', supports_live: false, tax_type: 'VAT / Percentage Tax' },
  { code: 'VN', name: 'Vietnam',        flag: '🇻🇳', supports_live: false, tax_type: 'VAT / e-Invoice' },
  { code: 'KR', name: 'South Korea',    flag: '🇰🇷', supports_live: false, tax_type: 'VAT / 세금계산서' },
]

interface Props {
  value: string
  onChange: (code: string) => void
  disabled?: boolean
}

export function CountrySelector({ value, onChange, disabled }: Props) {
  return (
    <div className="flex gap-2 flex-wrap">
      {COUNTRIES.map((c) => (
        <button
          key={c.code}
          type="button"
          disabled={disabled}
          onClick={() => onChange(c.code)}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${
            value === c.code
              ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <span>{c.flag}</span>
          <span>{c.name}</span>
          {c.supports_live && (
            <span className="ml-1 px-1.5 py-0.5 text-xs rounded bg-green-100 text-green-700">Live</span>
          )}
        </button>
      ))}
    </div>
  )
}

export function getCountryOption(code: string): CountryOption | undefined {
  return COUNTRIES.find((c) => c.code === code)
}

export { COUNTRIES }
