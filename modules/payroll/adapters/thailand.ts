import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class ThailandPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "TH",
    country_name: "Thailand",
    flag: "🇹🇭",
    currency: "THB",
    currency_symbol: "฿",
    locale: "th-TH",
    filing_frequency: "monthly",
    notes: "Social Security Fund (SSF) 5%/5% capped at ฿15,000 wage. PIT progressive.",
    deduction_types: [
      { key: "ssf_employee",  label: "SSF (Employee)",  short: "SSF",    side: "employee", default_rate: 5, description: "Social Security Fund — employee (max ฿750/month)" },
      { key: "ssf_employer",  label: "SSF (Employer)",  short: "SSF-ER", side: "employer", default_rate: 5, description: "Social Security Fund — employer (max ฿750/month)" },
      { key: "pvd_employee",  label: "PVD (Employee)",  short: "PVD",    side: "employee", default_rate: 0, description: "Provident Fund — voluntary" },
      { key: "pvd_employer",  label: "PVD (Employer)",  short: "PVD-ER", side: "employer", default_rate: 0, description: "Provident Fund — employer match" },
      { key: "pit",           label: "PIT (Income Tax)", short: "PIT",   side: "employee", default_rate: 0, description: "Personal Income Tax withholding" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const ssfCeiling = 15000
    const capped = Math.min(gross, ssfCeiling)
    const ssf_ee = Math.round(capped * 0.05 * 100) / 100
    const ssf_er = Math.round(capped * 0.05 * 100) / 100

    return {
      employee: { ssf_employee: ssf_ee, pvd_employee: 0, pit: 0 },
      employer: { ssf_employer: ssf_er, pvd_employer: 0 },
      total_employee_deductions: ssf_ee,
      total_employer_deductions: ssf_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "รายได้", deductions_title: "หักตามกฎหมาย", currency_symbol: "฿", statutory_name: "SSF / PVD / PIT" }
  }

  formatCurrency(amount: number): string {
    return `฿ ${amount.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
