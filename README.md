# OPC Suite

**A self-hosted ERP and CRM for one-person companies and small teams.** Free and open source under [AGPL-3.0-only](LICENSE).

OPC Suite (also called MyOPC) keeps contacts, quotations, orders, stock, purchasing, accounting, tax, people and projects in one place, on infrastructure you control. You bring your own database, your own AI provider key and your own payment gateway account.

![OPC Suite dashboard with contacts, products, open deals and recent activities](docs/screenshots/dashboard.webp)

> Every screenshot uses made-up companies, people and figures.

**Contents:** [What you get](#what-you-get) · [Screenshots](#screenshots) · [Quick start](#quick-start-on-your-computer) · [Hosted Supabase](#set-up-with-a-hosted-supabase-project) · [Deploy](#deploy-on-your-own-infrastructure) · [AI and MCP](#ai-and-mcp) · [Tax and payroll](#tax-and-payroll-coverage) · [Development](#development) · [License](#license)

## What you get

| Area | What it covers |
|---|---|
| **CRM** | Contacts, deals, activities, notes, and a calendar that also shows orders, purchases and public holidays |
| **Sales** | Quotations, sales orders with a step-by-step status flow, a drag-and-drop sales pipeline, projects, service planning |
| **Inventory** | Products, stock levels, reorder points, a movement log, stock counts, returns |
| **Procurement** | Suppliers, purchase orders, goods receipt into stock |
| **Finance** | Payments, profit and loss, balance sheet, receivable and payable aging, chart of accounts, journal entries, fixed assets, loans, recurring expenses, bank reconciliation, expense claims |
| **Tax** | e-Invoice drafts, with live submission to Malaysia's MyInvois. See [coverage](#tax-and-payroll-coverage) |
| **People** | Employees, departments, time off, attendance, payroll with statutory deductions |
| **Documents** | File storage linked to your records, with your own letterhead and quotation templates |

Moving an order forward does the related work for you. Confirming it reserves stock, shipping it deducts stock, and delivering it records the rest of the payment as received. Each of these automations can be turned off in Settings → Automation.

You only see what you need. HRM, Payroll, Service Planning and Expense Claims are off by default, and any module can be switched on or off in Settings → Modules without losing data.

## Screenshots

### Sales

| Sales orders | Sales pipeline |
|---|---|
| ![Sales orders list with status, balance due and next action](docs/screenshots/sales-orders.webp) | ![Sales pipeline board with orders grouped by stage](docs/screenshots/sales-pipeline.webp) |
| **Quotations** | **Projects** |
| ![Quotations list with draft, sent and accepted totals](docs/screenshots/quotations.webp) | ![Projects list with progress and budget](docs/screenshots/projects.webp) |

### Stock and purchasing

| Inventory | Purchases |
|---|---|
| ![Inventory list with low-stock alerts](docs/screenshots/inventory.webp) | ![Purchase orders with pending and received status](docs/screenshots/purchases.webp) |

### Finance

| Accounting overview | Profit and loss |
|---|---|
| ![Accounting overview with cash flow, receivables and payables](docs/screenshots/accounting.webp) | ![Profit and loss statement for the year](docs/screenshots/profit-and-loss.webp) |

### Tax, contacts and calendar

| Tax compliance | Contacts |
|---|---|
| ![Tax compliance page with e-Invoice drafts by country](docs/screenshots/tax-compliance.webp) | ![Contact cards](docs/screenshots/contacts.webp) |
| **Calendar** | **Modules** |
| ![Month calendar showing deliveries and public holidays](docs/screenshots/calendar.webp) | ![Settings page for turning modules on and off](docs/screenshots/modules.webp) |

### On a phone

The layout adapts to small screens. OPC Suite can also be installed as an app from the browser.

![Dashboard, sales orders and inventory on a phone](docs/screenshots/mobile.webp)

## Quick start on your computer

You need:

- [Node.js](https://nodejs.org) 20 or newer
- [Docker](https://docs.docker.com/get-docker/), which the Supabase CLI uses to run a local database

**1. Get the code**

```bash
git clone https://github.com/TSA-AI-Solution-Advisory-M-Sdn-Bhd/OPC-Suite.git
cd OPC-Suite
npm install
```

**2. Start the database**

```bash
npx supabase start
npx supabase status -o env
```

The first command creates a local Supabase and applies every migration. The second prints the values for the next step.

**3. Configure**

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `API_URL` from step 2 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `ANON_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY` | `SERVICE_ROLE_KEY`. Server only; never ship this to the browser. |
| `SUPABASE_JWT_SECRET` | `JWT_SECRET`. Needed for personal API tokens and MCP. |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` |
| `AI_KEY_ENCRYPTION_SECRET` | Output of `openssl rand -hex 32`. Needed to store AI provider keys. |

**4. Create your account and run**

```bash
npm run user:create -- you@example.com "Your Name"
npm run dev
```

There is no public sign-up page. The first command creates a confirmed account and prints a one-time password, unless you set `OPC_NEW_USER_PASSWORD`.

Open [http://localhost:3000](http://localhost:3000) and sign in. A short onboarding asks about your business and turns on the modules that fit.

## Set up with a hosted Supabase project

Use this for a real workspace. Back up the database first if it already has data.

1. Create a project at [supabase.com](https://supabase.com), then fill in the same six variables in `.env.local`. The URL, keys and JWT secret are under **Project Settings → API**. `NEXT_PUBLIC_APP_URL` is your public origin.

2. Apply the migrations:

   ```bash
   npx supabase link
   npx supabase db push
   ```

   If you cannot use the CLI, `node scripts/run-migrations.mjs --all` applies every migration file. It does not record history, so do not run it on a database that already has these migrations. It reads `SUPABASE_DB_HOST`, `SUPABASE_DB_PASSWORD`, and `SUPABASE_PROJECT_REF` (or `SUPABASE_DB_USER`). Use the session pooler host from Supabase → Connect, because the direct `db.<ref>.supabase.co` host is IPv6-only on many networks.

3. In **Authentication → URL Configuration**, set the Site URL to `NEXT_PUBLIC_APP_URL`, and add that origin and `{origin}/auth/callback` to the Redirect URLs. Password reset lands there.

4. In **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**, but keep the **Email** provider enabled. Disabling the provider also blocks sign-in.

5. Create your account with `npm run user:create`, as in the quick start.

Every other variable is optional and documented in [`.env.example`](.env.example) and the [self-host runbook](docs/env-runbook.md), which also covers storage buckets and migration problems.

<details>
<summary>Upgrading a project that ran the earlier hosted product</summary>

After the migrations:

- Empty and delete the `support` storage bucket (Dashboard → Storage). SQL drops its policies but cannot delete the bucket.
- Confirm the orphan-signup cron job is gone. The migration unschedules it. Leaving it in place deletes accounts that have no subscription row.

</details>

## Deploy on your own infrastructure

```bash
npm run build
npm run start
```

- Set the same environment variables on the host. `NEXT_PUBLIC_APP_URL` must be the public `https` origin.
- Set `AI_KEY_ENCRYPTION_SECRET` before anyone saves an AI key. Changing it later makes stored keys unreadable.
- `vercel.json` is a starting point for a Vercel project you own. This repository does not deploy itself anywhere.

## AI and MCP

**Your own AI key.** Each user stores a provider key in Settings → AI. The list includes OpenAI, Anthropic, Google, xAI, Mistral, Groq, OpenRouter, DeepSeek, Qwen, Zhipu, Moonshot, MiniMax, Yi and Baichuan. Keys are encrypted before they are stored. `OPENAI_API_KEY` in the environment is only a fallback for embeddings and OCR when that user has no key saved.

![AI settings page with the list of providers](docs/screenshots/ai-settings.webp)

With a key saved, you can photograph a business card and have its details filled into a new contact.

**Connect an AI assistant.** OPC Suite includes a [Model Context Protocol](https://modelcontextprotocol.io) server with 132 tools, covering contacts, products, stock, orders, purchasing, accounting reports, tax invoices, people, projects, documents and more.

- Clients that speak remote HTTP connect to `{NEXT_PUBLIC_APP_URL}/api/mcp` with OAuth or a personal access token from Settings → Developer. Tokens can be limited to the scopes an assistant needs.
- Clients that only speak stdio use the bridge in [`packages/opc-mcp`](packages/opc-mcp/README.md). `OPC_BASE_URL` must be your own instance. There is no default host.

**REST API.** The same workspace is available over HTTP, described in `{NEXT_PUBLIC_APP_URL}/openapi.json`.

## Tax and payroll coverage

| Feature | Coverage |
|---|---|
| **e-Invoice submission** | Malaysia (LHDN MyInvois), using your own credentials |
| **Tax invoice drafts only** | Singapore, Indonesia, Thailand, United States, United Kingdom, Australia, India, Germany, Japan, UAE, Saudi Arabia, Philippines, Vietnam, South Korea |
| **Payroll deductions** | Malaysia, Singapore, United States, United Kingdom, Australia, India, Indonesia, Thailand, Germany, Japan |

Rates and rules change. Check every figure with a qualified accountant or the tax authority before you file or pay.

**Not included yet:** Settings → Payment Gateway stores your own gateway credentials, but OPC Suite does not take live card payments through them.

## Development

Built with Next.js 15, React 19, TypeScript, Tailwind CSS 4 and Supabase (PostgreSQL, Auth and Storage).

```
app/         pages and API routes
modules/     one folder per business area (sales, inventory, accounting, ...)
components/  shared interface parts
lib/         auth, AI providers, MCP server, tax ID checks, tracking, formatting
supabase/    database migrations and local configuration
packages/    opc-mcp, the stdio bridge for AI clients
docs/        self-host runbook and other notes
tests/e2e/   Playwright tests
```

Before you open a pull request:

```bash
npm run typecheck
npm run lint
npm run build
```

End-to-end layout tests start a production server on port 3100. Signed-in mobile tests run only when `E2E_USER_EMAIL` and `E2E_USER_PASSWORD` are set.

```bash
npm run test:e2e
```

Found a bug or have an idea? Open an issue. Leave out customer data, keys and passwords.

## License

OPC Suite, including the `packages/opc-mcp` bridge and the Codex plugin manifest, is licensed under the GNU Affero General Public License v3.0 only. You can run, study, modify and share it under those terms. If you modify it and let people use that version over a network, you must offer them the corresponding source. See section 13 of the [LICENSE](LICENSE).

## About TSA AI

OPC Suite is a community release by [TSA AI](https://www.tsa-ai.com/product/opc-suite). TSA AI's paid work is separate: custom ERP and operating systems, and agentic AI consultancy, built from a client's ISO documentation.
