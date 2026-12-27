"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "vaul";
import { Search, X, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileSearchSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface SearchSuggestion {
  href: string;
  label: string;
  hint?: string;
}

/**
 * Hard-coded quick-action suggestions. Tweak when adding new top-level pages.
 * Keep the list short — the universal search backend (if any) takes over once
 * the user starts typing.
 */
const QUICK_LINKS: SearchSuggestion[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/contacts", label: "Contacts", hint: "CRM" },
  { href: "/dashboard/deals", label: "Deals", hint: "CRM" },
  { href: "/dashboard/sales-orders", label: "Sales orders", hint: "Sales" },
  { href: "/dashboard/quotations", label: "Quotations", hint: "Sales" },
  { href: "/dashboard/sales-pipeline", label: "Sales pipeline", hint: "Sales" },
  { href: "/dashboard/inventory", label: "Inventory", hint: "Inventory" },
  { href: "/dashboard/products", label: "Products", hint: "Inventory" },
  { href: "/dashboard/purchases", label: "Purchases", hint: "Procurement" },
  { href: "/dashboard/suppliers", label: "Suppliers", hint: "Procurement" },
  { href: "/dashboard/accounting", label: "Accounting", hint: "Finance" },
  { href: "/dashboard/tax-compliance", label: "Tax compliance", hint: "Finance" },
  { href: "/dashboard/hrm", label: "HR", hint: "People" },
  { href: "/dashboard/payroll", label: "Payroll", hint: "People" },
  { href: "/dashboard/projects", label: "Projects" },
  { href: "/dashboard/calendar", label: "Calendar" },
  { href: "/dashboard/settings", label: "Settings" },
];

/**
 * Full-height search sheet for mobile. Slides up from the top, hosts a
 * focused search input and a list of quick-link suggestions filtered by
 * the current query (case-insensitive substring).
 */
export function MobileSearchSheet({ open, onOpenChange }: MobileSearchSheetProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open]);

  const filtered = query.trim()
    ? QUICK_LINKS.filter((s) =>
        s.label.toLowerCase().includes(query.trim().toLowerCase())
      )
    : QUICK_LINKS;

  function go(href: string) {
    router.push(href);
    onOpenChange(false);
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      direction="top"
      shouldScaleBackground={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[60] bg-black/40" />
        <Drawer.Content
          className={cn(
            "fixed top-0 left-0 right-0 z-[60] flex max-h-[92dvh] flex-col bg-white outline-none",
            "rounded-b-2xl shadow-xl",
            "pt-[env(safe-area-inset-top)]"
          )}
        >
          <Drawer.Title className="sr-only">Search</Drawer.Title>

          <div className="flex items-center gap-2 px-3 pt-3 pb-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                ref={inputRef}
                data-testid="mobile-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filtered[0]) {
                    e.preventDefault();
                    go(filtered[0].href);
                  }
                }}
                placeholder="Search pages…"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-base outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="grid h-11 w-11 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Close search"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="border-t border-slate-100" />

          <div className="flex-1 overflow-y-auto px-2 py-2">
            <p className="px-2 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Quick links
            </p>
            <ul className="space-y-0.5">
              {filtered.length === 0 && (
                <li className="px-3 py-6 text-center text-sm text-slate-400">
                  No matches.
                </li>
              )}
              {filtered.map((s) => (
                <li key={s.href}>
                  <button
                    type="button"
                    onClick={() => go(s.href)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm text-slate-800 hover:bg-slate-50 active:bg-slate-100 min-h-[44px]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="truncate font-medium">{s.label}</span>
                      {s.hint && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          {s.hint}
                        </span>
                      )}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-300" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
