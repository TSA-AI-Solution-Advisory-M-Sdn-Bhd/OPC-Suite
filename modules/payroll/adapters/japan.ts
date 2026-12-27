import type { PayrollAdapter, PayrollCountryCapabilities, DeductionResult, PayslipLabels } from "./index"

export class JapanPayrollAdapter implements PayrollAdapter {
  capabilities: PayrollCountryCapabilities = {
    country_code: "JP",
    country_name: "Japan",
    flag: "🇯🇵",
    currency: "JPY",
    currency_symbol: "¥",
    locale: "ja-JP",
    filing_frequency: "monthly",
    notes: "厚生年金 18.3% (折半), 健康保険 ~10% (折半), 雇用保険 0.6%/0.95%, 所得税源泉徴収",
    deduction_types: [
      { key: "kosei_employee",   label: "厚生年金 (Employee)",   short: "厚年",    side: "employee", default_rate: 9.15, description: "Employees Pension — half of 18.3%" },
      { key: "kosei_employer",   label: "厚生年金 (Employer)",   short: "厚年-事", side: "employer", default_rate: 9.15, description: "Employees Pension — employer half" },
      { key: "kenpo_employee",   label: "健康保険 (Employee)",   short: "健保",    side: "employee", default_rate: 5,    description: "Health Insurance — employee half (~10% total)" },
      { key: "kenpo_employer",   label: "健康保険 (Employer)",   short: "健保-事", side: "employer", default_rate: 5,    description: "Health Insurance — employer half" },
      { key: "koyo_employee",    label: "雇用保険 (Employee)",   short: "雇保",    side: "employee", default_rate: 0.6,  description: "Employment Insurance — employee" },
      { key: "koyo_employer",    label: "雇用保険 (Employer)",   short: "雇保-事", side: "employer", default_rate: 0.95, description: "Employment Insurance — employer" },
      { key: "shotokuzei",       label: "所得税",                short: "所得税",  side: "employee", default_rate: 0,    description: "Income tax withholding" },
      { key: "juminzei",         label: "住民税",                short: "住民税",  side: "employee", default_rate: 0,    description: "Resident tax (deducted from June)" },
    ],
  }

  calculateDeductions(gross: number): DeductionResult {
    const kosei_ee = Math.round(gross * 0.0915 * 100) / 100
    const kosei_er = Math.round(gross * 0.0915 * 100) / 100
    const kenpo_ee = Math.round(gross * 0.05 * 100) / 100
    const kenpo_er = Math.round(gross * 0.05 * 100) / 100
    const koyo_ee  = Math.round(gross * 0.006 * 100) / 100
    const koyo_er  = Math.round(gross * 0.0095 * 100) / 100

    return {
      employee: { kosei_employee: kosei_ee, kenpo_employee: kenpo_ee, koyo_employee: koyo_ee, shotokuzei: 0, juminzei: 0 },
      employer: { kosei_employer: kosei_er, kenpo_employer: kenpo_er, koyo_employer: koyo_er },
      total_employee_deductions: kosei_ee + kenpo_ee + koyo_ee,
      total_employer_deductions: kosei_er + kenpo_er + koyo_er,
    }
  }

  getPayslipLabels(): PayslipLabels {
    return { earnings_title: "支給", deductions_title: "控除", currency_symbol: "¥", statutory_name: "厚年 / 健保 / 雇保 / 所得税" }
  }

  formatCurrency(amount: number): string {
    return `¥ ${Math.round(amount).toLocaleString("ja-JP")}`
  }
}
