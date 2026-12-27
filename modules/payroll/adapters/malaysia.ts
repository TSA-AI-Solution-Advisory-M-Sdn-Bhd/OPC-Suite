import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class MalaysiaPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "MY",
    country_name: "Malaysia",
    flag: "🇲🇾",
    currency: "MYR",
    currency_symbol: "RM",
    locale: "en-MY",
    filing_frequency: "monthly",
    notes: "EPF, SOCSO, EIS, PCB (Monthly Tax Deduction)",
    deduction_types: [
      { key: "epf_employee",   label: "EPF (Employee)",   short: "EPF",   side: "employee", default_rate: 11,    description: "Employees Provident Fund — employee share" },
      { key: "epf_employer",   label: "EPF (Employer)",   short: "EPF-ER", side: "employer", default_rate: 13,  description: "Employees Provident Fund — employer share" },
      { key: "socso_employee", label: "SOCSO (Employee)", short: "SOCSO", side: "employee", default_rate: 0.5,   description: "Social Security Organisation — employee" },
      { key: "socso_employer", label: "SOCSO (Employer)", short: "SOCSO-ER", side: "employer", default_rate: 1.75, description: "Social Security Organisation — employer" },
      { key: "eis_employee",   label: "EIS (Employee)",   short: "EIS",   side: "employee", default_rate: 0.2,   description: "Employment Insurance System — employee" },
      { key: "eis_employer",   label: "EIS (Employer)",   short: "EIS-ER", side: "employer", default_rate: 0.2, description: "Employment Insurance System — employer" },
      { key: "pcb_tax",        label: "PCB (Tax)",        short: "PCB",   side: "employee", default_rate: 0,     description: "Potongan Cukai Bulanan — monthly tax deduction" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const epf_ee  = Math.round(gross * 0.11 * 100) / 100
    const epf_er  = Math.round(gross * 0.13 * 100) / 100
    const socso_ee = Math.round(gross * 0.005 * 100) / 100
    const socso_er = Math.round(gross * 0.0175 * 100) / 100
    const eis_ee  = Math.round(gross * 0.002 * 100) / 100
    const eis_er  = Math.round(gross * 0.002 * 100) / 100

    return {
      employee: { epf_employee: epf_ee, socso_employee: socso_ee, eis_employee: eis_ee, pcb_tax: 0 },
      employer: { epf_employer: epf_er, socso_employer: socso_er, eis_employer: eis_er },
      total_employee_deductions: epf_ee + socso_ee + eis_ee,
      total_employer_deductions: epf_er + socso_er + eis_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Earnings", deductions_title: "Statutory Deductions", currency_symbol: "RM", statutory_name: "EPF / SOCSO / EIS / PCB" }
  }

  formatCurrency(amount: number): string {
    return `RM ${amount.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
