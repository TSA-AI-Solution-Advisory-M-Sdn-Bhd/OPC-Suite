import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class IndiaPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "IN",
    country_name: "India",
    flag: "🇮🇳",
    currency: "INR",
    currency_symbol: "₹",
    locale: "en-IN",
    filing_frequency: "monthly",
    notes: "EPF 12%/12%, ESI 0.75%/3.25% (wage ≤₹21,000). Professional Tax varies by state.",
    deduction_types: [
      { key: "pf_employee",    label: "PF (Employee)",    short: "PF",      side: "employee", default_rate: 12,   description: "Employees' Provident Fund — employee (12% of basic)" },
      { key: "pf_employer",    label: "PF (Employer)",    short: "PF-ER",   side: "employer", default_rate: 12,   description: "EPF employer contribution (3.67% EPF + 8.33% EPS)" },
      { key: "esi_employee",   label: "ESI (Employee)",   short: "ESI",     side: "employee", default_rate: 0.75, description: "Employee State Insurance — employee" },
      { key: "esi_employer",   label: "ESI (Employer)",   short: "ESI-ER",  side: "employer", default_rate: 3.25, description: "Employee State Insurance — employer" },
      { key: "professional_tax", label: "Professional Tax", short: "PT",    side: "employee", default_rate: 0,    description: "State professional tax (max ₹2,500/month)" },
      { key: "tds",            label: "TDS (Income Tax)", short: "TDS",     side: "employee", default_rate: 0,    description: "Tax Deducted at Source under Section 192" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const esiWageCeiling = 21000
    const pf_ee  = Math.round(gross * 0.12 * 100) / 100
    const pf_er  = Math.round(gross * 0.12 * 100) / 100
    const esi_ee = gross <= esiWageCeiling ? Math.round(gross * 0.0075 * 100) / 100 : 0
    const esi_er = gross <= esiWageCeiling ? Math.round(gross * 0.0325 * 100) / 100 : 0

    return {
      employee: { pf_employee: pf_ee, esi_employee: esi_ee, professional_tax: 0, tds: 0 },
      employer: { pf_employer: pf_er, esi_employer: esi_er },
      total_employee_deductions: pf_ee + esi_ee,
      total_employer_deductions: pf_er + esi_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "Earnings", deductions_title: "Statutory Deductions", currency_symbol: "₹", statutory_name: "PF / ESI / TDS" }
  }

  formatCurrency(amount: number): string {
    return `₹ ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
