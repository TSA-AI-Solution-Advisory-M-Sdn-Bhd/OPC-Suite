import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class GenericPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities

  constructor(countryCode: string) {
    this.capabilities = {
      country_code: countryCode,
      country_name: countryCode,
      flag: "🌐",
      currency: "USD",
      currency_symbol: "$",
      locale: "en-US",
      filing_frequency: "monthly",
      notes: "Generic payroll — add custom deductions manually. No statutory calculations.",
      deduction_types: [
        { key: "income_tax",   label: "Income Tax",   short: "Tax",   side: "employee", default_rate: 0, description: "Withholding income tax" },
        { key: "social_fund",  label: "Social Fund",  short: "Social", side: "both",    default_rate: 0, description: "Social insurance / pension" },
        { key: "other",        label: "Other",        short: "Other", side: "employee",  default_rate: 0, description: "Other statutory deductions" },
      ],
    }
  }

  calculateDeductions(_gross: number): DeductionResult {
    return {
      employee: { income_tax: 0, social_fund: 0, other: 0 },
      employer: { social_fund: 0 },
      total_employee_deductions: 0,
      total_employer_deductions: 0,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Earnings", deductions_title: "Deductions", currency_symbol: "$", statutory_name: "Custom Deductions" }
  }

  formatCurrency(amount: number): string {
    return `$ ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
