import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class GermanyPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "DE",
    country_name: "Germany",
    flag: "🇩🇪",
    currency: "EUR",
    currency_symbol: "€",
    locale: "de-DE",
    filing_frequency: "monthly",
    notes: "Sozialversicherung: KV, RV, AV, PV. Lohnsteuer progressive. Solidaritätszuschlag.",
    deduction_types: [
      { key: "kv_employee",   label: "Krankenversicherung (Employee)", short: "KV",     side: "employee", default_rate: 7.3,  description: "Health insurance — employee half (~7.3% + surcharge)" },
      { key: "kv_employer",   label: "Krankenversicherung (Employer)", short: "KV-ER",  side: "employer", default_rate: 7.3,  description: "Health insurance — employer half" },
      { key: "rv_employee",   label: "Rentenversicherung (Employee)",  short: "RV",     side: "employee", default_rate: 9.3,  description: "Pension insurance — employee half" },
      { key: "rv_employer",   label: "Rentenversicherung (Employer)",  short: "RV-ER",  side: "employer", default_rate: 9.3,  description: "Pension insurance — employer half" },
      { key: "av_employee",   label: "Arbeitslosenversicherung (Employee)", short: "AV", side: "employee", default_rate: 1.3, description: "Unemployment insurance — employee" },
      { key: "av_employer",   label: "Arbeitslosenversicherung (Employer)", short: "AV-ER", side: "employer", default_rate: 1.3, description: "Unemployment insurance — employer" },
      { key: "pv_employee",   label: "Pflegeversicherung (Employee)",  short: "PV",     side: "employee", default_rate: 1.7,  description: "Long-term care insurance — employee" },
      { key: "pv_employer",   label: "Pflegeversicherung (Employer)",  short: "PV-ER",  side: "employer", default_rate: 1.7,  description: "Long-term care insurance — employer" },
      { key: "lohnsteuer",    label: "Lohnsteuer",                     short: "LSt",    side: "employee", default_rate: 0,    description: "Income tax withholding" },
      { key: "soli",          label: "Solidaritätszuschlag",           short: "Soli",   side: "employee", default_rate: 0,    description: "Solidarity surcharge (5.5% of income tax)" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const kv_ee = Math.round(gross * 0.073 * 100) / 100
    const kv_er = Math.round(gross * 0.073 * 100) / 100
    const rv_ee = Math.round(gross * 0.093 * 100) / 100
    const rv_er = Math.round(gross * 0.093 * 100) / 100
    const av_ee = Math.round(gross * 0.013 * 100) / 100
    const av_er = Math.round(gross * 0.013 * 100) / 100
    const pv_ee = Math.round(gross * 0.017 * 100) / 100
    const pv_er = Math.round(gross * 0.017 * 100) / 100

    return {
      employee: { kv_employee: kv_ee, rv_employee: rv_ee, av_employee: av_ee, pv_employee: pv_ee, lohnsteuer: 0, soli: 0 },
      employer: { kv_employer: kv_er, rv_employer: rv_er, av_employer: av_er, pv_employer: pv_er },
      total_employee_deductions: kv_ee + rv_ee + av_ee + pv_ee,
      total_employer_deductions: kv_er + rv_er + av_er + pv_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Bezüge", deductions_title: "Abzüge", currency_symbol: "€", statutory_name: "KV / RV / AV / PV / LSt" }
  }

  formatCurrency(amount: number): string {
    return `€ ${amount.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
