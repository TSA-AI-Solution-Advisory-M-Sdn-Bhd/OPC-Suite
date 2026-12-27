/**
 * Payroll Adapter Registry
 *
 * Each country registers an adapter that defines statutory deduction rules.
 * The registry resolves the right adapter by country code.
 * Unknown countries fall back to GenericPayrollAdapter (manual deductions only).
 */

export interface DeductionType {
  key: string
  label: string
  short: string
  side: "employee" | "employer" | "both"
  default_rate: number
  description?: string
}

export interface DeductionResult {
  employee: Record<string, number>
  employer: Record<string, number>
  total_employee_deductions: number
  total_employer_deductions: number
}

export interface PayslipLabels {
  earnings_title: string
  deductions_title: string
  currency_symbol: string
  statutory_name: string
}

export interface PayrollCountryCapabilities {
  country_code: string
  country_name: string
  flag: string
  currency: string
  currency_symbol: string
  locale: string
  deduction_types: DeductionType[]
  filing_frequency: "monthly" | "quarterly" | "annual"
  notes?: string
}

export interface PayrollAdapter {
  capabilities: PayrollCountryCapabilities
  calculateDeductions(gross: number, config?: Record<string, unknown>): DeductionResult
  getPayslipLabels(): PayslipLabels
  formatCurrency(amount: number): string
}

// ─── Registry ────────────────────────────────────────────────────────────────

import { MalaysiaPayrollAdapter } from "./malaysia"
import { SingaporePayrollAdapter } from "./singapore"
import { USPayrollAdapter } from "./usa"
import { UKPayrollAdapter } from "./uk"
import { AustraliaPayrollAdapter } from "./australia"
import { IndiaPayrollAdapter } from "./india"
import { IndonesiaPayrollAdapter } from "./indonesia"
import { ThailandPayrollAdapter } from "./thailand"
import { GermanyPayrollAdapter } from "./germany"
import { JapanPayrollAdapter } from "./japan"
import { GenericPayrollAdapter } from "./generic"

const adapters: Record<string, PayrollAdapter> = {
  MY: new MalaysiaPayrollAdapter(),
  SG: new SingaporePayrollAdapter(),
  US: new USPayrollAdapter(),
  GB: new UKPayrollAdapter(),
  AU: new AustraliaPayrollAdapter(),
  IN: new IndiaPayrollAdapter(),
  ID: new IndonesiaPayrollAdapter(),
  TH: new ThailandPayrollAdapter(),
  DE: new GermanyPayrollAdapter(),
  JP: new JapanPayrollAdapter(),
}

export function getPayrollAdapter(countryCode: string): PayrollAdapter {
  return adapters[countryCode.toUpperCase()] ?? new GenericPayrollAdapter(countryCode)
}

export function getAllPayrollCapabilities(): PayrollCountryCapabilities[] {
  return Object.values(adapters).map((a) => a.capabilities)
}
