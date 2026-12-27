/**
 * Employee pay components — standing allowances and incentives.
 *
 * A payroll run folds these into `payroll_items.allowances`. Two shapes:
 *   - recurring: paid on every run whose period overlaps the component's
 *     effective window
 *   - one-off:   paid once, then stamped with `consumed_by_item_id` so a later
 *     run cannot pay it again (the same guard `claims.payroll_item_id` uses)
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type PayComponentKind = "allowance" | "incentive";

export interface PayComponent {
  id: string;
  employee_id: string;
  kind: PayComponentKind;
  label: string;
  amount: number;
  recurring: boolean;
  effective_from: string | null;
  effective_to: string | null;
  is_active: boolean;
  consumed_by_item_id: string | null;
}

/** One line of `payroll_items.allowance_breakdown`. */
export interface AllowanceBreakdownEntry {
  source: "component" | "claim" | "manual";
  kind?: PayComponentKind;
  label: string;
  amount: number;
  ref_id?: string | null;
}

export const PAY_COMPONENT_WRITABLE_FIELDS = [
  "kind", "label", "amount", "recurring", "effective_from", "effective_to",
  "is_active", "notes",
] as const;

/**
 * True when a component should be paid in a run covering [periodStart, periodEnd].
 *
 * An open-ended window (null from / null to) is treated as unbounded, so a
 * component with no dates applies to every run. A one-off that has already been
 * consumed never applies again.
 */
export function appliesToPeriod(
  component: PayComponent,
  periodStart: string,
  periodEnd: string
): boolean {
  if (!component.is_active) return false;
  if (component.consumed_by_item_id) return false;
  if (Number(component.amount) <= 0) return false;

  // Overlap test: the component's window must intersect the pay period.
  if (component.effective_from && component.effective_from > periodEnd) return false;
  if (component.effective_to && component.effective_to < periodStart) return false;

  return true;
}

/**
 * Fetch every component that should be paid to `employeeIds` for this period,
 * grouped by employee.
 */
export async function componentsForPeriod(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  userId: string,
  employeeIds: string[],
  periodStart: string,
  periodEnd: string
): Promise<Record<string, PayComponent[]>> {
  if (employeeIds.length === 0) return {};

  const { data } = await supabase
    .from("employee_pay_components")
    .select(
      "id, employee_id, kind, label, amount, recurring, effective_from, effective_to, is_active, consumed_by_item_id"
    )
    .eq("user_id", userId)
    .in("employee_id", employeeIds)
    .eq("is_active", true)
    .is("consumed_by_item_id", null);

  const byEmployee: Record<string, PayComponent[]> = {};
  for (const raw of (data ?? []) as PayComponent[]) {
    if (!appliesToPeriod(raw, periodStart, periodEnd)) continue;
    (byEmployee[raw.employee_id] ??= []).push(raw);
  }
  return byEmployee;
}

export function sumComponents(components: PayComponent[]): number {
  return Math.round(
    components.reduce((total, c) => total + Number(c.amount ?? 0), 0) * 100
  ) / 100;
}

export function toBreakdown(components: PayComponent[]): AllowanceBreakdownEntry[] {
  return components.map((c) => ({
    source: "component" as const,
    kind: c.kind,
    label: c.label,
    amount: Number(c.amount ?? 0),
    ref_id: c.id,
  }));
}

/**
 * `payroll_items.allowance_breakdown` arrives with migration 069. Deployments
 * pick up code before an operator applies migrations, so writing the column
 * unconditionally would break payroll run creation in that window with
 * "Could not find the 'allowance_breakdown' column".
 *
 * We probe once per process and cache the answer: the itemised breakdown is a
 * presentational nicety, and it must never be the reason a payroll run fails.
 * `allowances` remains the authoritative total either way.
 */
let breakdownColumnAvailable: boolean | null = null;

export function isMissingBreakdownColumn(error: { message?: string } | null): boolean {
  return Boolean(error?.message && /allowance_breakdown/i.test(error.message));
}

export async function hasBreakdownColumn(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>
): Promise<boolean> {
  if (breakdownColumnAvailable !== null) return breakdownColumnAvailable;

  const { error } = await supabase
    .from("payroll_items")
    .select("allowance_breakdown")
    .limit(1);

  breakdownColumnAvailable = !isMissingBreakdownColumn(error);
  if (!breakdownColumnAvailable) {
    console.warn(
      "[payroll] payroll_items.allowance_breakdown is missing — apply migration 069 to itemise allowances. Runs will still be created."
    );
  }
  return breakdownColumnAvailable;
}
