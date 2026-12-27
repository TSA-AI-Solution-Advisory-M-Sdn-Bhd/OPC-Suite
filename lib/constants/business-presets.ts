/**
 * Smart module presets based on a user's business profile.
 *
 * When a user picks "Service / Consulting" we don't show them Inventory or
 * Purchases — they don't need those.
 *
 * These are *suggestions*, not enforcements — the user can always override
 * via Settings → Modules.
 */

import { MODULE_DEFAULTS, type ModuleKey } from "./modules";

export type BusinessType = "service" | "product" | "digital" | "retail" | "hybrid";

export type EmployeeSize = "solo" | "contractors" | "small_team" | "mid_team";

/**
 * For each business type, list the modules that should be ON beyond the
 * lean defaults. Everything not mentioned keeps its MODULE_DEFAULTS value.
 */
const BY_BUSINESS_TYPE: Record<BusinessType, Partial<Record<ModuleKey, boolean>>> = {
  // Consultant / agency: invoices + time + projects matter. Inventory does not.
  service: {
    inventory: false,
    products: false,        // services don't need a product catalog
    purchases: false,
    suppliers: false,
    projects: true,
    return_goods: false,    // no physical returns
  },

  // Sells physical goods + ships them.
  product: {
    inventory: true,
    products: true,
    purchases: true,
    suppliers: true,
    return_goods: true,
    projects: false,
  },

  // SaaS / courses / digital downloads — no physical inventory.
  digital: {
    inventory: false,
    products: true,         // SaaS plans, courses are still "products"
    purchases: false,
    suppliers: false,
    return_goods: false,
    projects: false,
  },

  // Brick-and-mortar / e-commerce retail.
  retail: {
    inventory: true,
    products: true,
    purchases: true,
    suppliers: true,
    return_goods: true,
    projects: false,
  },

  // Hybrid: leave most things on; user can prune.
  hybrid: {},
};

/**
 * Employee-size overrides — only kick in HRM/payroll/expense claims when the
 * user has actual people beyond themselves.
 */
const BY_EMPLOYEE_SIZE: Record<EmployeeSize, Partial<Record<ModuleKey, boolean>>> = {
  solo: {
    hrm: false,
    payroll: false,
    expense_claims: false,
    service_planning: false,
  },
  contractors: {
    hrm: false,
    payroll: false,
    expense_claims: false,
    service_planning: false,
  },
  small_team: {
    hrm: true,
    payroll: true,
    expense_claims: true,
  },
  mid_team: {
    hrm: true,
    payroll: true,
    expense_claims: true,
    service_planning: true,
  },
};

/**
 * Compute the recommended module set for a (business_type, employee_size) pair.
 */
export function recommendedModules(
  businessType: BusinessType | null | undefined,
  employeeSize: EmployeeSize | null | undefined
): Record<ModuleKey, boolean> {
  const base: Record<ModuleKey, boolean> = { ...MODULE_DEFAULTS };

  if (businessType && BY_BUSINESS_TYPE[businessType]) {
    Object.assign(base, BY_BUSINESS_TYPE[businessType]);
  }
  if (employeeSize && BY_EMPLOYEE_SIZE[employeeSize]) {
    Object.assign(base, BY_EMPLOYEE_SIZE[employeeSize]);
  }

  return base;
}
