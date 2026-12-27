import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class IndonesiaPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "ID",
    country_name: "Indonesia",
    flag: "🇮🇩",
    currency: "IDR",
    currency_symbol: "Rp",
    locale: "id-ID",
    filing_frequency: "monthly",
    notes: "BPJS Ketenagakerjaan (JHT, JP, JKK, JKM) + BPJS Kesehatan. PPh 21 progressive.",
    deduction_types: [
      { key: "bpjs_jht_employee",  label: "BPJS JHT (Employee)",  short: "JHT",     side: "employee", default_rate: 2,    description: "Jaminan Hari Tua — old age savings" },
      { key: "bpjs_jht_employer",  label: "BPJS JHT (Employer)",  short: "JHT-ER",  side: "employer", default_rate: 3.7,  description: "Jaminan Hari Tua — employer" },
      { key: "bpjs_jp_employee",   label: "BPJS JP (Employee)",   short: "JP",      side: "employee", default_rate: 1,    description: "Jaminan Pensiun — pension" },
      { key: "bpjs_jp_employer",   label: "BPJS JP (Employer)",   short: "JP-ER",   side: "employer", default_rate: 2,    description: "Jaminan Pensiun — employer" },
      { key: "bpjs_kes_employee",  label: "BPJS Kesehatan (Employee)", short: "Kes", side: "employee", default_rate: 1,   description: "Health insurance — employee" },
      { key: "bpjs_kes_employer",  label: "BPJS Kesehatan (Employer)", short: "Kes-ER", side: "employer", default_rate: 4, description: "Health insurance — employer" },
      { key: "bpjs_jkk_employer",  label: "BPJS JKK (Employer)",  short: "JKK",     side: "employer", default_rate: 0.24, description: "Jaminan Kecelakaan Kerja — work accident" },
      { key: "bpjs_jkm_employer",  label: "BPJS JKM (Employer)",  short: "JKM",     side: "employer", default_rate: 0.3,  description: "Jaminan Kematian — death benefit" },
      { key: "pph21",              label: "PPh 21",                short: "PPh21",   side: "employee", default_rate: 0,    description: "Progressive income tax" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const jpCeiling = 9559600
    const cappedJP = Math.min(gross, jpCeiling)

    const jht_ee  = Math.round(gross * 0.02 * 100) / 100
    const jht_er  = Math.round(gross * 0.037 * 100) / 100
    const jp_ee   = Math.round(cappedJP * 0.01 * 100) / 100
    const jp_er   = Math.round(cappedJP * 0.02 * 100) / 100
    const kes_ee  = Math.round(gross * 0.01 * 100) / 100
    const kes_er  = Math.round(gross * 0.04 * 100) / 100
    const jkk_er  = Math.round(gross * 0.0024 * 100) / 100
    const jkm_er  = Math.round(gross * 0.003 * 100) / 100

    return {
      employee: { bpjs_jht_employee: jht_ee, bpjs_jp_employee: jp_ee, bpjs_kes_employee: kes_ee, pph21: 0 },
      employer: { bpjs_jht_employer: jht_er, bpjs_jp_employer: jp_er, bpjs_kes_employer: kes_er, bpjs_jkk_employer: jkk_er, bpjs_jkm_employer: jkm_er },
      total_employee_deductions: jht_ee + jp_ee + kes_ee,
      total_employer_deductions: jht_er + jp_er + kes_er + jkk_er + jkm_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Penghasilan", deductions_title: "Potongan Wajib", currency_symbol: "Rp", statutory_name: "BPJS / PPh 21" }
  }

  formatCurrency(amount: number): string {
    return `Rp ${Math.round(amount).toLocaleString("id-ID")}`
  }
}
