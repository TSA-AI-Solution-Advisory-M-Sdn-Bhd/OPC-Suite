import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class USPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "US",
    country_name: "United States",
    flag: "🇺🇸",
    currency: "USD",
    currency_symbol: "$",
    locale: "en-US",
    filing_frequency: "quarterly",
    notes: "FICA (Social Security 6.2% + Medicare 1.45%). Federal/state income tax withheld separately.",
    deduction_types: [
      { key: "ss_employee",      label: "Social Security (Employee)", short: "SS",       side: "employee", default_rate: 6.2,  description: "OASDI — wage base limit $168,600 (2024)" },
      { key: "ss_employer",      label: "Social Security (Employer)", short: "SS-ER",    side: "employer", default_rate: 6.2,  description: "OASDI employer match" },
      { key: "medicare_employee", label: "Medicare (Employee)",       short: "Med",      side: "employee", default_rate: 1.45, description: "Medicare tax — no wage cap" },
      { key: "medicare_employer", label: "Medicare (Employer)",       short: "Med-ER",   side: "employer", default_rate: 1.45, description: "Medicare employer match" },
      { key: "federal_tax",      label: "Federal Income Tax",        short: "FIT",      side: "employee", default_rate: 0,    description: "Withholding based on W-4" },
      { key: "state_tax",        label: "State Income Tax",          short: "SIT",      side: "employee", default_rate: 0,    description: "Varies by state" },
      { key: "futa",             label: "FUTA",                      short: "FUTA",     side: "employer", default_rate: 0.6,  description: "Federal Unemployment Tax (first $7,000)" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const ssWageCap = 168600 / 12
    const cappedSS  = Math.min(gross, ssWageCap)
    const ss_ee     = Math.round(cappedSS * 0.062 * 100) / 100
    const ss_er     = Math.round(cappedSS * 0.062 * 100) / 100
    const med_ee    = Math.round(gross * 0.0145 * 100) / 100
    const med_er    = Math.round(gross * 0.0145 * 100) / 100
    const futa      = Math.round(Math.min(gross, 7000 / 12) * 0.006 * 100) / 100

    return {
      employee: { ss_employee: ss_ee, medicare_employee: med_ee, federal_tax: 0, state_tax: 0 },
      employer: { ss_employer: ss_er, medicare_employer: med_er, futa },
      total_employee_deductions: ss_ee + med_ee,
      total_employer_deductions: ss_er + med_er + futa,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Earnings", deductions_title: "Payroll Taxes & Withholding", currency_symbol: "$", statutory_name: "FICA / Federal / State Tax" }
  }

  formatCurrency(amount: number): string {
    return `$ ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
