/**
 * Single source of truth for module identifiers + their default-enabled state.
 *
 * Previously these were duplicated across the sidebar, moduleGuard, and
 * settings/modules page — and the three diverged, so a fresh user could see
 * a module in the sidebar that the settings page claimed was off.
 *
 * Defaults are tuned for a **solo founder** (one-person company), which is
 * who the system primarily serves. Heavyweight modules (HRM, Payroll,
 * Service Planning, Expense Claims) are off-by-default — solo founders
 * don't need to manage their own leave balance or reimburse themselves.
 *
 * Users who want those modules opt in via Settings → Modules, or get them
 * pre-selected by their answer to "what kind of business is this?" during
 * onboarding (see lib/constants/business-presets.ts).
 */

export type ModuleKey =
  | "contacts"
  | "products"
  | "inventory"
  | "sales_orders"
  | "sales_pipeline"
  | "quotations"
  | "purchases"
  | "suppliers"
  | "accounting"
  | "tax_compliance"
  | "hrm"
  | "payroll"
  | "return_goods"
  | "expense_claims"
  | "documents"
  | "deals"
  | "activities"
  | "notes"
  | "service_planning"
  | "calendar"
  | "projects";

/**
 * OPC-tuned defaults. A new user gets the **lean core** out of the box.
 * Modules off-by-default are still fully wired — they're just not in the
 * sidebar until the user enables them.
 */
export const MODULE_DEFAULTS: Record<ModuleKey, boolean> = {
  // ── Core: every business needs these ─────────────────────────────────────
  contacts:        true,
  products:        true,
  quotations:      true,
  sales_orders:    true,
  sales_pipeline:  true,
  inventory:       true,
  purchases:       true,
  suppliers:       true,
  accounting:      true,
  tax_compliance:  true,
  documents:       true,
  calendar:        true,
  activities:      true,
  notes:           true,
  deals:           true,
  return_goods:    true,
  projects:        true,

  // ── Optional: turn on only if you need them ──────────────────────────────
  hrm:             false,  // solo founder doesn't need leave tracking
  payroll:         false,  // requires HRM; only if you have employees
  service_planning: false, // field-service dispatch — niche
  expense_claims:  false,  // employee reimbursement — needs HRM
};

/**
 * Merge a user's saved settings with the defaults so callers always get a
 * complete map and never undefined holes.
 */
export function mergeModuleSettings(
  saved: Record<string, boolean> | null | undefined
): Record<ModuleKey, boolean> {
  return { ...MODULE_DEFAULTS, ...((saved ?? {}) as Partial<Record<ModuleKey, boolean>>) };
}
