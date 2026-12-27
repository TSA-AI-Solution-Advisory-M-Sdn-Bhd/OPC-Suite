import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class UKPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "GB",
    country_name: "United Kingdom",
    flag: "🇬🇧",
    currency: "GBP",
    currency_symbol: "£",
    locale: "en-GB",
    filing_frequency: "monthly",
    notes: "NIC Class 1 (employee 8%/2%, employer 13.8%). PAYE income tax. Auto-enrolment pension.",
    deduction_types: [
      { key: "nic_employee",    label: "NIC (Employee)",    short: "NIC",     side: "employee", default_rate: 8,    description: "National Insurance — employee (8% on £12,570–£50,270, 2% above)" },
      { key: "nic_employer",    label: "NIC (Employer)",    short: "NIC-ER",  side: "employer", default_rate: 13.8, description: "National Insurance — employer (13.8% above £9,100)" },
      { key: "paye_tax",        label: "PAYE Income Tax",   short: "PAYE",    side: "employee", default_rate: 0,    description: "Pay As You Earn — based on tax code" },
      { key: "pension_employee", label: "Pension (Employee)", short: "Pen",   side: "employee", default_rate: 5,    description: "Workplace pension — employee minimum" },
      { key: "pension_employer", label: "Pension (Employer)", short: "Pen-ER", side: "employer", default_rate: 3,   description: "Workplace pension — employer minimum" },
      { key: "student_loan",    label: "Student Loan",      short: "SL",      side: "employee", default_rate: 0,    description: "Student loan repayment (Plan 2: 9% above £27,295)" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const annualGross = gross * 12
    const nicThreshold = 12570 / 12
    const nicUpperLimit = 50270 / 12
    const erThreshold = 9100 / 12

    let nic_ee = 0
    if (gross > nicThreshold) {
      const band1 = Math.min(gross, nicUpperLimit) - nicThreshold
      const band2 = Math.max(gross - nicUpperLimit, 0)
      nic_ee = Math.round((band1 * 0.08 + band2 * 0.02) * 100) / 100
    }

    const nic_er = gross > erThreshold ? Math.round((gross - erThreshold) * 0.138 * 100) / 100 : 0
    const pension_ee = Math.round(gross * 0.05 * 100) / 100
    const pension_er = Math.round(gross * 0.03 * 100) / 100

    return {
      employee: { nic_employee: nic_ee, paye_tax: 0, pension_employee: pension_ee, student_loan: 0 },
      employer: { nic_employer: nic_er, pension_employer: pension_er },
      total_employee_deductions: nic_ee + pension_ee,
      total_employer_deductions: nic_er + pension_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Earnings", deductions_title: "Statutory Deductions", currency_symbol: "£", statutory_name: "NIC / PAYE / Pension" }
  }

  formatCurrency(amount: number): string {
    return `£ ${amount.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
