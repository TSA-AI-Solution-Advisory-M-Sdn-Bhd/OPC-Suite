import Link from "next/link";
import {
  Database, GitBranch, Bot, ArrowRight, Zap, ToggleLeft, Code2, Receipt, Coins, Truck,
  RotateCcw, Receipt as ReceiptIcon, FileText, Stamp, CreditCard, CalendarClock, User, Globe,
} from "lucide-react";

const sections = [
  {
    href: "/dashboard/settings/profile",
    icon: User,
    color: "bg-blue-50 text-blue-600",
    title: "Profile",
    description: "Update your name, country, language, and account preferences",
  },
  {
    href: "/dashboard/settings/letterhead",
    icon: Stamp,
    color: "bg-violet-50 text-violet-600",
    title: "Company Letterhead",
    description: "Upload logo, set company name, address, and registration — appears on all documents",
  },
  {
    href: "/dashboard/settings/pipeline",
    icon: GitBranch,
    color: "bg-amber-50 text-amber-600",
    title: "Pipeline Stages",
    description: "Customise lead, deal and sales order pipeline stages",
  },
  {
    href: "/dashboard/settings/ai",
    icon: Bot,
    color: "bg-purple-50 text-purple-600",
    title: "AI Settings",
    description: "Bring-your-own-key for OpenAI, Anthropic, Google, OpenRouter and 9+ other providers",
  },
  {
    href: "/dashboard/settings/data",
    icon: Database,
    color: "bg-slate-50 text-slate-600",
    title: "Data Export",
    description: "Export contacts, leads, deals, and activities as CSV",
  },
  {
    href: "/dashboard/settings/automation",
    icon: Zap,
    color: "bg-yellow-50 text-yellow-600",
    title: "Automation",
    description: "Toggle inventory, accounting, tax, and auto-send automation chains",
  },
  {
    href: "/dashboard/settings/modules",
    icon: ToggleLeft,
    color: "bg-indigo-50 text-indigo-600",
    title: "Modules",
    description: "Enable or disable CRM modules — Inventory, Purchases, Suppliers and more",
  },
  {
    href: "/dashboard/settings/tax-compliance",
    icon: Receipt,
    color: "bg-emerald-50 text-emerald-600",
    title: "Tax Compliance",
    description: "Configure e-Invoice API credentials and tax registrations per country",
  },
  {
    href: "/dashboard/settings/region",
    icon: Globe,
    color: "bg-indigo-50 text-indigo-600",
    title: "Region & Localization",
    description: "Language, timezone, fiscal year start, and tax-inclusive pricing — drives all date/number/report formatting",
  },
  {
    href: "/dashboard/settings/currency",
    icon: Coins,
    color: "bg-cyan-50 text-cyan-600",
    title: "Currency",
    description: "Set default currency used across Sales Orders, Purchases, Accounting",
  },
  {
    href: "/dashboard/settings/tracking",
    icon: Truck,
    color: "bg-sky-50 text-sky-600",
    title: "Shipping & Tracking",
    description: "Connect AfterShip, TrackingMore, 17Track or a custom courier API for parcel tracking",
  },
  {
    href: "/dashboard/settings/developer",
    icon: Code2,
    color: "bg-teal-50 text-teal-600",
    title: "Developer API",
    description: "REST API reference for all modules — integrate your own systems",
  },
  {
    href: "/dashboard/settings/payment-gateway",
    icon: CreditCard,
    color: "bg-emerald-50 text-emerald-600",
    title: "Payment Gateway",
    description: "Connect Stripe, iPay88, Xendit, Razorpay, or 15+ gateways to accept online payments",
  },
  {
    href: "/dashboard/settings/returns",
    icon: RotateCcw,
    color: "bg-orange-50 text-orange-600",
    title: "Returns Settings",
    description: "Configure return approval thresholds, SLA windows, and settlement options",
  },
  {
    href: "/dashboard/settings/expense-claims",
    icon: ReceiptIcon,
    color: "bg-rose-50 text-rose-600",
    title: "Expense Claims Settings",
    description: "Configure expense categories, OCR, approval thresholds, and reimbursement SLA",
  },
  {
    href: "/dashboard/settings/documents",
    icon: FileText,
    color: "bg-sky-50 text-sky-600",
    title: "Documents Settings",
    description: "Configure document categories, storage limits, and auto-categorization rules",
  },
  {
    href: "/dashboard/settings/service-planning",
    icon: CalendarClock,
    color: "bg-blue-50 text-blue-600",
    title: "Service Planning",
    description: "Configure service types, default durations, and scheduling preferences",
  },
  {
    href: "/dashboard/settings/quotation-templates",
    icon: FileText,
    color: "bg-fuchsia-50 text-fuchsia-600",
    title: "Quotation Templates",
    description: "Set default company info, terms, notes, tax rate, and currency for quotation PDFs",
  },
];

export default function SettingsPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your account, workspace preferences, and feature settings</p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {sections.map(({ href, icon: Icon, color, title, description }) => (
          <Link key={href} href={href}>
            <div className="group flex items-center gap-4 bg-white rounded-2xl border border-slate-100 p-4 hover:shadow-md hover:border-slate-200 transition-all">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-900 text-sm">{title}</div>
                <div className="text-slate-500 text-xs mt-0.5 truncate">{description}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors shrink-0" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
