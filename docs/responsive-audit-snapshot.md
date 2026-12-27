# Responsive audit snapshot

After Phases 0-4 + audit-batch cleanup + Playwright validation:

- **Before audit-batch:** 158 findings
- **After audit-batch + mobile e2e fixes:** 53 findings (-105)

## Remaining findings (all advisory / intentional)

- `grid-no-mobile-base` × 22 — intentional 2-3 col stat-card / product-tile
  grids where 2-col on phone is the desired density (product picker, KPI
  cards, login social tiles, e-invoice qty/price/tax inputs).
- `big-table` × 30 — analytical tables in module enterprise views.
  Migrate page-by-page to `<ResponsiveTable>` when those pages are next
  touched. Tables get an automatic horizontal scroll fallback via the
  `main table:not([data-no-scroll])` rule in `app/globals.css`.
- `fixed-width-no-cap` × 1 — `min-w-[900px]` on payroll table inside an
  `overflow-x-auto` container, intentional horizontal scroll.

## Validation

Playwright smoke tests run on iPhone 13 (WebKit), Pixel 5 (Chromium) and
iPad Mini verify there is **no horizontal overflow** on:

- `/` (signed-out visitors land on `/login`)
- `/login`
- `/forgot-password`
- `/dashboard` (verifies the auth-gate redirect, also overflow-free)

`/limited`, `/pricing`, and `/register` were removed with the marketing site. `/signup` and `/register` redirect to `/login`.

The finding table below is a snapshot from before that removal. `app/page.tsx` is now a redirect to the dashboard.

Run with `npm run test:e2e:mobile`.

## How to regenerate

```bash
npm run audit:responsive              # markdown report to stdout
npm run audit:responsive:strict       # exit 1 if findings > 0 (CI gate)
```


## Responsive audit — 53 findings

### Summary

| Rule | Count |
|---|---:|
| grid-no-mobile-base | 22 |
| big-table | 30 |
| fixed-width-no-cap | 1 |

### Detail

| File | Line | Rule | Snippet |
|---|---:|---|---|
| app/(auth)/login/page.tsx | 209 | grid-no-mobile-base | `<div className="mt-6 grid grid-cols-3 gap-3 text-center">` |
| app/dashboard/settings/ai/page.tsx | 226 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">` |
| app/dashboard/settings/ai/page.tsx | 249 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">` |
| app/dashboard/settings/developer/ai-connections.tsx | 395 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">` |
| app/dashboard/settings/developer/usage.tsx | 104 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">` |
| app/page.tsx | 528 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">` |
| modules/accounting/views/AccountingDashboardView.tsx | 217 | big-table | `Table has ~5 columns — consider <ResponsiveTable>` |
| modules/accounting/views/AccountingEnterpriseView.tsx | 126 | big-table | `Table has ~31 columns — consider <ResponsiveTable>` |
| modules/accounting/views/BankReconciliationView.tsx | 189 | big-table | `Table has ~10 columns — consider <ResponsiveTable>` |
| modules/deals/views/DealsListView.tsx | 126 | big-table | `Table has ~6 columns — consider <ResponsiveTable>` |
| modules/documents/views/DocumentsDashboardView.tsx | 326 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">` |
| modules/documents/views/DocumentsDashboardView.tsx | 408 | big-table | `Table has ~6 columns — consider <ResponsiveTable>` |
| modules/expense-claims/views/ExpenseClaimsDashboardView.tsx | 138 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-4">` |
| modules/expense-claims/views/ExpenseClaimsDashboardView.tsx | 210 | big-table | `Table has ~9 columns — consider <ResponsiveTable>` |
| modules/fixed-assets/views/FixedAssetsView.tsx | 279 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-4">` |
| modules/fixed-assets/views/FixedAssetsView.tsx | 532 | big-table | `Table has ~9 columns — consider <ResponsiveTable>` |
| modules/hrm/views/EmployeeDetailView.tsx | 307 | grid-no-mobile-base | `<div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">` |
| modules/hrm/views/EmployeeDetailView.tsx | 531 | big-table | `Table has ~22 columns — consider <ResponsiveTable>` |
| modules/hrm/views/EmployeeDetailView.tsx | 643 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">` |
| modules/hrm/views/HrmDashboardView.tsx | 354 | big-table | `Table has ~18 columns — consider <ResponsiveTable>` |
| modules/inventory/views/InventoryEnterpriseView.tsx | 366 | big-table | `Table has ~23 columns — consider <ResponsiveTable>` |
| modules/inventory/views/InventoryListView.tsx | 315 | big-table | `Table has ~8 columns — consider <ResponsiveTable>` |
| modules/loans/views/LoansView.tsx | 603 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm lg:flex-shrink-0">` |
| modules/loans/views/LoansView.tsx | 744 | big-table | `Table has ~6 columns — consider <ResponsiveTable>` |
| modules/payroll/views/PayrollDashboardView.tsx | 211 | big-table | `Table has ~12 columns — consider <ResponsiveTable>` |
| modules/payroll/views/PayrollDashboardView.tsx | 391 | grid-no-mobile-base | `<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">` |
| modules/payroll/views/PayrollDashboardView.tsx | 413 | fixed-width-no-cap | `<table className="w-full text-sm min-w-[900px]">` |
| modules/products/views/ProductEnterpriseView.tsx | 200 | big-table | `Table has ~7 columns — consider <ResponsiveTable>` |
| modules/projects/components/ProjectCostingTab.tsx | 106 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">` |
| modules/projects/components/ProjectCostingTab.tsx | 175 | big-table | `Table has ~10 columns — consider <ResponsiveTable>` |
| modules/projects/components/ProjectTasksTab.tsx | 147 | big-table | `Table has ~5 columns — consider <ResponsiveTable>` |
| modules/projects/components/ProjectTimeTab.tsx | 144 | big-table | `Table has ~6 columns — consider <ResponsiveTable>` |
| modules/projects/views/ProjectDetailView.tsx | 153 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">` |
| modules/projects/views/ProjectListView.tsx | 88 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">` |
| modules/purchases/views/PurchaseOrderDetailView.tsx | 164 | big-table | `Table has ~11 columns — consider <ResponsiveTable>` |
| modules/purchases/views/PurchaseOrderListView.tsx | 198 | big-table | `Table has ~8 columns — consider <ResponsiveTable>` |
| modules/quotations/views/QuotationDetailView.tsx | 385 | big-table | `Table has ~5 columns — consider <ResponsiveTable>` |
| modules/quotations/views/QuotationFormView.tsx | 532 | big-table | `Table has ~6 columns — consider <ResponsiveTable>` |
| modules/quotations/views/QuotationListView.tsx | 120 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-5 gap-4">` |
| modules/quotations/views/QuotationListView.tsx | 183 | big-table | `Table has ~8 columns — consider <ResponsiveTable>` |
| modules/recurring-expenses/views/RecurringExpensesView.tsx | 262 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-4">` |
| modules/recurring-expenses/views/RecurringExpensesView.tsx | 360 | big-table | `Table has ~7 columns — consider <ResponsiveTable>` |
| modules/returns/views/ReturnsDashboardView.tsx | 112 | grid-no-mobile-base | `<div className="grid grid-cols-2 sm:grid-cols-4 gap-4">` |
| modules/returns/views/ReturnsDashboardView.tsx | 183 | big-table | `Table has ~8 columns — consider <ResponsiveTable>` |
| modules/sales-orders/views/SalesOrderDetailView.tsx | 240 | big-table | `Table has ~11 columns — consider <ResponsiveTable>` |
| modules/sales-orders/views/SalesOrderListView.tsx | 254 | big-table | `Table has ~9 columns — consider <ResponsiveTable>` |
| modules/suppliers/views/SuppliersView.tsx | 306 | big-table | `Table has ~9 columns — consider <ResponsiveTable>` |
| modules/tax-compliance/views/einvoice/EInvoiceDetailView.tsx | 216 | big-table | `Table has ~7 columns — consider <ResponsiveTable>` |
| modules/tax-compliance/views/einvoice/EInvoiceListView.tsx | 117 | big-table | `Table has ~8 columns — consider <ResponsiveTable>` |
| modules/tax-compliance/views/einvoice/EInvoiceNewView.tsx | 271 | grid-no-mobile-base | `<div className="grid grid-cols-3 gap-2 md:contents">` |
| modules/tax-compliance/views/returns/TaxReturnsView.tsx | 103 | big-table | `Table has ~9 columns — consider <ResponsiveTable>` |

[audit:responsive] 53 advisory finding(s). Run with --strict in CI to enforce.
