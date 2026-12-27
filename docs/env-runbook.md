# OPC Suite — self-host runbook

The root [README](../README.md) is the setup path. This page is the
operator detail behind it: environment variables, storage, and migrations.

Accounts are created with `npm run user:create`. There is no public
sign-up page. For a hosted project, in the Supabase dashboard under
Authentication → Sign In / Providers, turn off "Allow new users to sign up"
and keep the Email provider itself enabled. Disabling the Email provider also
blocks sign-in. `supabase/config.toml` is already set this way for the local
CLI.

## Environment variables

Copy `.env.example` to `.env.local`. Required values:

| Variable | Role |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only admin client. Never expose it to the browser. |
| `SUPABASE_JWT_SECRET` | Signs Personal API Tokens used by MCP and other agents |
| `NEXT_PUBLIC_APP_URL` | Public origin of this instance, no trailing slash |
| `AI_KEY_ENCRYPTION_SECRET` | Required when `NODE_ENV=production` and a BYOK key is saved or read. 64 hex chars (`openssl rand -hex 32`). |

Optional:

| Variable | Role |
|---|---|
| `OPENAI_API_KEY` | Server fallback for embeddings and OCR when the user has not saved a key in Settings → AI |
| `LHDN_CLIENT_ID`, `LHDN_CLIENT_SECRET`, `LHDN_ENVIRONMENT` | Malaysia MyInvois fallback. Per-user credentials in Settings → Tax Compliance take precedence. `LHDN_ENVIRONMENT` is `sandbox` or `production`. |
| `OPC_NEW_USER_PASSWORD` | Password for `npm run user:create`. If unset, a password is generated and printed once. |
| `E2E_BASE_URL`, `E2E_USER_EMAIL`, `E2E_USER_PASSWORD` | Playwright. Authenticated tests skip when the user vars are empty. |

`scripts/run-migrations.mjs` also reads `SUPABASE_PROJECT_REF`, `SUPABASE_DB_HOST`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`, `SUPABASE_DB_NAME`, `SUPABASE_DB_PORT`, and `MIGRATIONS`. See below.

The stdio bridge in `packages/opc-mcp` reads `OPC_BASE_URL` and `OPC_API_TOKEN` (both required) and optional `OPC_AGENT_KIND`. Those are not read by the Next.js app.

Per-user payment gateway keys (Stripe and the other adapters under Settings → Payment Gateway) are stored for that user. They are not platform environment variables.

## Auth redirect URLs

Password reset sends the user to `{origin}/auth/callback`. In Supabase → Authentication → URL Configuration set:

- Site URL: the same value as `NEXT_PUBLIC_APP_URL`
- Redirect URLs: that origin, and `{origin}/auth/callback`

For the local CLI, `supabase/config.toml` already allows `http://localhost:3000` and `http://127.0.0.1:3000`.

## Storage buckets

Migrations create private buckets:

- `company-assets` — logo and letterhead
- `products` — product images
- `product-brochures`
- `payment-slips`
- `user-documents` — documents, claim receipts, business cards (`20261212000000_ensure_user_documents_bucket.sql`)

`support` was the Help & Support attachment bucket. Migration `20261210000000_remove_admin_billing_support.sql` drops its policies. Supabase cannot delete a bucket from SQL. On an existing project, empty the `support` bucket and delete it in Dashboard → Storage after you have a backup.

Upload size limits still use `user_profiles.storage_quota_gb` (default 5 GB). That cap is per user. It is not a subscription check.

## Database migrations

Back up the database before applying migrations to anything that already has data.

Preferred, because the Supabase CLI records what already ran:

```bash
npx supabase link
npx supabase db push
```

Fallback when you have a direct session-pooler connection and no CLI history. This does **not** record applied files. Running it again on a database that already migrated will try every statement and stop on the first real error.

```bash
node scripts/run-migrations.mjs --all
```

A subset:

```bash
MIGRATIONS=069_employee_pay_components.sql node scripts/run-migrations.mjs
```

`20261210000000_remove_admin_billing_support.sql` drops the admin, affiliate, promo-code, and support-ticket tables, and it unschedules the orphan-signup job. Leave that job removed: without billing, the job would delete accounts that have no subscription row.

Historical billing tables (`user_subscriptions`, `subscription_plans`, `stripe_webhook_events`) are kept so an existing database does not lose old rows. The application no longer reads or writes them.

Migration `051_billing_pipeline_repair.sql` no longer contains the one-off production data repair (a user id and live Stripe ids). If that file already ran on a database, do not re-apply it. If the Supabase CLI reports that the local file does not match the applied version, repair the history row for that version. Do not replay the file onto production.

### Fresh installs and schema drift (December 2026)

Before this change, `supabase db push` could not build a working database from an empty project. The CLI skipped three files whose names did not match `<digits>_name.sql`. Several files used syntax PostgreSQL does not accept. Some tables and columns the app uses were never created by any migration. All files now apply in order to an empty database.

Historical files changed only so they can run on an empty database:

| File | Change |
|---|---|
| `001_initial_schema.sql`, `020_currency_ai_promo.sql`, `052_user_calendars.sql` | Now hold the statements of `000b_trigger_alias.sql`, `020a_quotations.sql` and `052b_user_calendars_search_path.sql`, which were deleted. |
| `006_automation_additions.sql` | Drops two policies that `003` already created before re-creating them. |
| `011`, `012`, `014` | Replace `CREATE POLICY IF NOT EXISTS` / `ADD CONSTRAINT IF NOT EXISTS`, which PostgreSQL does not support, with guarded statements. |
| `046_security_advisor_fixes.sql` | Creates the `credit_balance` view only when the retired `credit_ledger` table exists. |
| `067_pipelines_versioning_hardening.sql` | Creates `pipelines`, `pipeline_stages.pipeline_id` and `pipeline_stages.position` if they are missing. |

A database that already recorded these versions does not re-run them. If the CLI reports that a local file does not match the applied version, repair the history row as for `051`. Do not replay the files.

Two new migrations add what the app reads and writes. Every step checks first, so on a database that already has a column or table, that step does nothing:

- `20261218000000_contacts_match_app_schema.sql`: `contacts.name` and the other contact fields, a text `address`, and `contact_documents`.
- `20261218010000_repair_schema_drift.sql`: lead fields; deal `stage_id`, `pipeline_id`, `expected_close_date` and `description`; activity `status` and `scheduled_at`; meeting and call history fields; product `photos`, `documents` and `specifications`; POS dining fields on sales orders; fixed-asset disposal fields. It copies values from the older columns (`pipeline_stage_id`, `close_date`, `start_time`, `images`, `disposal_*`) and keeps those columns. It removes the foreign key on `deals.pipeline_stage_id`, because two foreign keys from `deals` to `pipeline_stages` make stage lookups on deals fail.

### Payments and order balances (`20261227000000`)

`20261227000000_payments_update_orders.sql` corrects figures the app showed wrongly. Run it together with the matching app version.

- `sales_orders.amount_paid` and `purchase_orders.amount_paid` now follow the payments linked to the order. A database trigger updates them whenever a payment is added, changed or deleted. Existing orders with linked payments are filled in once.
- Payments created by claims and recurring expenses are accepted and labelled as such. Existing claim payments are relabelled.

What changes in the reports:

| Figure | Before | Now |
|---|---|---|
| Other expenses | Outbound payments minus received purchases, so rent and similar costs could disappear | Every outbound payment that is not linked to a purchase order, a sales order or a claim |
| Expense claims | Claims paid directly or through payroll were counted twice | Counted once. Supplier claims reduce the total. Settlements that move no money (replacement, credit note, return to stock, write-off) count as zero |
| Revenue | All inbound payments | Inbound payments, minus refunds on sales orders, without supplier refunds |
| Receivable and payable | Full order total | What is still to be paid, freight included |

Supplier payments recorded before this version are not linked to a purchase order, so they now count as expenses next to the purchase itself. To correct one, edit the payment under Accounting → Overview and choose its purchase order.

## Sales order automation

Flags live in Settings → Automation (stored per user, not as env vars):

| Flag | Effect |
|---|---|
| Inventory | Reserve stock when a sales order is confirmed, deduct it on delivery |
| Accounting | Record what is still to be paid as received when the order is delivered |
| Tax | Create a draft tax invoice when the order is confirmed |

The chain is idempotent: confirming or delivering again does not insert a second stock movement or invoice.
