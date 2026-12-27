import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class AustraliaPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "AU",
    country_name: "Australia",
    flag: "🇦🇺",
    currency: "AUD",
    currency_symbol: "A$",
    locale: "en-AU",
    filing_frequency: "quarterly",
    notes: "Super Guarantee 11.5% (2024-25). PAYG withholding. Medicare Levy 2%.",
    deduction_types: [
      { key: "super_employer",    label: "Superannuation (Employer)", short: "Super",    side: "employer", default_rate: 11.5, description: "Super Guarantee — employer obligation" },
      { key: "payg_tax",          label: "PAYG Withholding",         short: "PAYG",     side: "employee", default_rate: 0,    description: "Pay As You Go income tax withholding" },
      { key: "medicare_levy",     label: "Medicare Levy",            short: "Med",      side: "employee", default_rate: 2,    description: "Medicare Levy 2% of taxable income" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const super_er = Math.round(gross * 0.115 * 100) / 100
    const medicare = Math.round(gross * 0.02 * 100) / 100

    return {
      employee: { payg_tax: 0, medicare_levy: medicare },
      employer: { super_employer: super_er },
      total_employee_deductions: medicare,
      total_employer_deductions: super_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Earnings", deductions_title: "Tax & Super", currency_symbol: "A$", statutory_name: "PAYG / Super / Medicare Levy" }
  }

  formatCurrency(amount: number): string {
    return `A$ ${amount.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
