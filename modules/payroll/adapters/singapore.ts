import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class SingaporePayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "SG",
    country_name: "Singapore",
    flag: "🇸🇬",
    currency: "SGD",
    currency_symbol: "S$",
    locale: "en-SG",
    filing_frequency: "monthly",
    notes: "CPF (OW ceiling S$6,800/month). Rates shown for age ≤55.",
    deduction_types: [
      { key: "cpf_employee",   label: "CPF (Employee)",   short: "CPF",    side: "employee", default_rate: 20,   description: "Central Provident Fund — employee share (age ≤55)" },
      { key: "cpf_employer",   label: "CPF (Employer)",   short: "CPF-ER", side: "employer", default_rate: 17,   description: "Central Provident Fund — employer share (age ≤55)" },
      { key: "sdl",            label: "SDL",              short: "SDL",    side: "employer", default_rate: 0.25, description: "Skills Development Levy" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const owCeiling = 6800
    const cappedWage = Math.min(gross, owCeiling)
    const cpf_ee = Math.round(cappedWage * 0.20 * 100) / 100
    const cpf_er = Math.round(cappedWage * 0.17 * 100) / 100
    const sdl    = Math.round(Math.max(gross * 0.0025, 2) * 100) / 100

    return {
      employee: { cpf_employee: cpf_ee },
      employer: { cpf_employer: cpf_er, sdl },
      total_employee_deductions: cpf_ee,
      total_employer_deductions: cpf_er + sdl,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Earnings", deductions_title: "Statutory Deductions", currency_symbol: "S$", statutory_name: "CPF / SDL" }
  }

  formatCurrency(amount: number): string {
    return `S$ ${amount.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
