"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ExportItem {
  key: string;
  label: string;
  desc: string;
  group: "crm" | "commerce" | "finance" | "operations" | "hrm";
}

const EXPORTS: ExportItem[] = [
  // CRM
  { key: "contacts", label: "Contacts", desc: "All contact records with tags and social handles", group: "crm" },
  { key: "leads", label: "Leads", desc: "All leads with stage and pipeline info", group: "crm" },
  { key: "deals", label: "Deals", desc: "Deals with values, stages, and close dates", group: "crm" },
  { key: "activities", label: "Activities", desc: "Tasks, calls, meetings log", group: "crm" },
  { key: "notes", label: "Notes", desc: "All saved notes", group: "crm" },
  // Commerce
  { key: "products", label: "Products", desc: "Product catalog with SKU, price, and categories", group: "commerce" },
  { key: "sales_orders", label: "Sales Orders", desc: "All sales orders with line items and statuses", group: "commerce" },
  { key: "purchases", label: "Purchase Orders", desc: "Purchase orders with supplier and items", group: "commerce" },
  { key: "suppliers", label: "Suppliers", desc: "Supplier directory with payment terms", group: "commerce" },
  { key: "inventory", label: "Inventory", desc: "Stock levels, reorder points, and costs", group: "commerce" },
  { key: "quotations", label: "Quotations", desc: "Quotations with items and statuses", group: "commerce" },
  // Finance
  { key: "accounting_payments", label: "Payment Records", desc: "All payment records (AR/AP)", group: "finance" },
  { key: "journal_entries", label: "Journal Entries", desc: "Journal entries with line items", group: "finance" },
  { key: "tax_invoices", label: "Tax Invoices", desc: "E-Invoice / tax invoice records", group: "finance" },
  { key: "claims", label: "Claims & Returns", desc: "Customer returns, supplier returns, and expense claims", group: "finance" },
  { key: "documents", label: "Documents", desc: "Document metadata (receipts, invoices, contracts)", group: "finance" },
  // Operations
  { key: "service_jobs", label: "Service Jobs", desc: "Service jobs with assignments and statuses", group: "operations" },
  { key: "projects", label: "Projects", desc: "Projects with milestones and cost items", group: "operations" },
  { key: "tracking", label: "Shipment Tracking", desc: "Parcel tracking records and status history", group: "operations" },
  // HRM
  { key: "employees", label: "Employees", desc: "Employee directory with department and role", group: "hrm" },
  { key: "leave_requests", label: "Leave Requests", desc: "Leave applications and approval status", group: "hrm" },
  { key: "payroll_runs", label: "Payroll Runs", desc: "Payroll run summaries with line items", group: "hrm" },
];

const GROUPS: { id: ExportItem["group"]; label: string }[] = [
  { id: "crm", label: "CRM Data" },
  { id: "commerce", label: "Commerce & Inventory" },
  { id: "finance", label: "Finance & Accounting" },
  { id: "operations", label: "Operations" },
  { id: "hrm", label: "Human Resources" },
];

export default function DataExportPage() {
  const [loading, setLoading] = useState<string | null>(null);

  async function handleExport(type: string) {
    setLoading(type);
    try {
      const res = await fetch(`/api/export?type=${type}`);
      if (res.status === 204) {
        toast.info("No data to export yet.");
        return;
      }
      if (!res.ok) {
        toast.error("Export failed");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${type}_export.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`${type} exported`);
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/settings"
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Data Export</h1>
        <p className="mt-1 text-sm text-slate-500">Download your data as CSV files — scoped to your account only</p>
      </div>

      {GROUPS.map((group) => {
        const items = EXPORTS.filter((e) => e.group === group.id);
        return (
          <Card key={group.id}>
            <CardHeader>
              <CardTitle className="text-sm text-slate-700">{group.label}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {items.map(({ key, label, desc }) => (
                <div key={key} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                  <div>
                    <div className="font-medium text-sm text-slate-900">{label}</div>
                    <div className="text-xs text-slate-400">{desc}</div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleExport(key)}
                    disabled={!!loading}
                    className="gap-2 shrink-0"
                  >
                    {loading === key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    Export
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}

      <p className="text-xs text-slate-400">
        Exports are scoped to your account only. Data is downloaded directly to your browser.
      </p>
    </div>
  );
}
