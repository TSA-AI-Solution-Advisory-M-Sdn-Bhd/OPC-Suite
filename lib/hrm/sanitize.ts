/**
 * HRM payload sanitizer.
 *
 * Postgres rejects empty strings for `uuid` and `date` columns with
 * `invalid input syntax for type uuid: ""`, and the same for `date`.
 * Browser forms naturally produce `""` whenever the user clears an
 * optional field, so every HRM POST/PATCH must coerce those keys to
 * `null` before hitting the DB.
 *
 * Keep this list authoritative — any new nullable uuid/date column on
 * an HRM table should be added here, otherwise the form will crash on
 * save the first time the user leaves it blank.
 */

const NULLABLE_UUID_KEYS = new Set([
  // employees
  "department_id",
  // attendance_records
  // leave_requests
  "employee_id",
  "approved_by",
  // departments (legacy — accepted but ignored in OPC mode)
  "head_employee_id",
]);

const NULLABLE_DATE_KEYS = new Set([
  // employees
  "join_date",
  "termination_date",
  // leave_requests
  "start_date",
  "end_date",
  // attendance_records
  "date",
]);

const NULLABLE_TIME_KEYS = new Set([
  // attendance_records
  "clock_in",
  "clock_out",
]);

/**
 * Returns a shallow-cloned body where empty strings on any of the
 * known nullable columns are converted to `null`. Other fields are
 * passed through untouched.
 *
 * The return type is intentionally loose (`any`) so that the result
 * can be passed straight into Supabase's strongly-typed
 * `.insert()` / `.update()` overloads — those expect concrete row
 * shapes that don't survive a `Record<string, unknown>` round-trip.
 * Callers should still validate domain invariants themselves; this
 * helper is only about data-type coercion.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sanitizeHrmBody(body: Record<string, unknown>): any {
  const out: Record<string, unknown> = { ...body };
  for (const key of Object.keys(out)) {
    if (out[key] !== "") continue;
    if (
      NULLABLE_UUID_KEYS.has(key) ||
      NULLABLE_DATE_KEYS.has(key) ||
      NULLABLE_TIME_KEYS.has(key)
    ) {
      out[key] = null;
    }
  }
  return out;
}
