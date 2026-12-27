"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import {
  BrainCircuit,
  Users,
  Users2,
  Package,
  LayoutDashboard,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Settings,
  Boxes,
  ShoppingCart,
  FileText,
  BookOpen,
  Receipt,
  Building2,
  Kanban,
  Wallet,
  RotateCcw,
  Receipt as ReceiptIcon,
  X,
  TrendingUp,
  ClipboardList,
  StickyNote,
  CalendarClock,
  CalendarDays,
  FolderKanban,
  FileSignature,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { MODULE_DEFAULTS, type ModuleKey } from "@/lib/constants/modules";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  key: ModuleKey | null;
}

interface NavGroup {
  id: string;
  label: string | null; // null = no group header (rendered flat)
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: null,
    items: [
      { href: "/dashboard",            label: "Dashboard",  icon: LayoutDashboard, key: null },
      { href: "/dashboard/calendar",   label: "Calendar",   icon: CalendarDays,    key: "calendar" },
    ],
  },
  {
    id: "crm",
    label: "CRM",
    items: [
      { href: "/dashboard/contacts",   label: "Contacts",   icon: Users,         key: "contacts" },
      { href: "/dashboard/deals",      label: "Deals",      icon: TrendingUp,    key: "deals" },
      { href: "/dashboard/activities", label: "Activities", icon: ClipboardList, key: "activities" },
      { href: "/dashboard/notes",      label: "Notes",      icon: StickyNote,    key: "notes" },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    items: [
      { href: "/dashboard/sales-orders",     label: "Sales Orders",     icon: FileText,        key: "sales_orders" },
      { href: "/dashboard/quotations",       label: "Quotations",       icon: FileSignature,   key: "quotations" },
      { href: "/dashboard/sales-pipeline",   label: "Sales Pipeline",   icon: Kanban,          key: "sales_pipeline" },
      { href: "/dashboard/service-planning", label: "Service Planning", icon: CalendarClock,   key: "service_planning" },
      { href: "/dashboard/projects",         label: "Projects",         icon: FolderKanban,    key: "projects" },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    items: [
      { href: "/dashboard/products",  label: "Products",  icon: Package, key: "products" },
      { href: "/dashboard/inventory", label: "Inventory", icon: Boxes,   key: "inventory" },
      { href: "/dashboard/returns",   label: "Returns",   icon: RotateCcw, key: "return_goods" },
    ],
  },
  {
    id: "procurement",
    label: "Procurement",
    items: [
      { href: "/dashboard/purchases", label: "Purchases", icon: ShoppingCart, key: "purchases" },
      { href: "/dashboard/suppliers", label: "Suppliers", icon: Building2,    key: "suppliers" },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    items: [
      { href: "/dashboard/accounting",     label: "Accounting",     icon: BookOpen,    key: "accounting" },
      { href: "/dashboard/tax-compliance", label: "Tax Compliance", icon: Receipt,     key: "tax_compliance" },
      { href: "/dashboard/expense-claims", label: "Expense Claims", icon: ReceiptIcon, key: "expense_claims" },
    ],
  },
  {
    id: "people",
    label: "People",
    items: [
      { href: "/dashboard/hrm",     label: "HRM",     icon: Users2, key: "hrm" },
      { href: "/dashboard/payroll", label: "Payroll", icon: Wallet, key: "payroll" },
    ],
  },
  {
    id: "files",
    label: "Files",
    items: [
      { href: "/dashboard/documents", label: "Documents", icon: FileText, key: "documents" },
    ],
  },
];

const DEFAULT_MODULE_SETTINGS: Record<ModuleKey, boolean> = MODULE_DEFAULTS;

const CACHE_KEY = "opc_module_settings_cache";
const CACHE_TTL_MS = 60_000;

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function Sidebar({ mobileOpen = false, onMobileClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [collapsed, setCollapsed] = useState(false);
  const [moduleSettings, setModuleSettings] = useState<Record<ModuleKey, boolean>>(DEFAULT_MODULE_SETTINGS);

  useEffect(() => {
    async function loadModuleSettings() {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const { data, ts } = JSON.parse(raw) as { data: Record<string, boolean>; ts: number };
          if (Date.now() - ts < CACHE_TTL_MS) {
            setModuleSettings({ ...DEFAULT_MODULE_SETTINGS, ...data });
            return;
          }
        }
      } catch { /* ignore */ }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("module_settings")
        .eq("id", user.id)
        .single();
      if (data?.module_settings) {
        const merged = { ...DEFAULT_MODULE_SETTINGS, ...(data.module_settings as Record<string, boolean>) };
        setModuleSettings(merged);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ data: data.module_settings, ts: Date.now() }));
        } catch { /* ignore */ }
      }
    }
    loadModuleSettings();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Close mobile drawer on route change
  useEffect(() => {
    onMobileClose?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => item.key === null || moduleSettings[item.key] !== false
    ),
  })).filter((g) => g.items.length > 0);

  const handleSignOut = useCallback(async () => {
    try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
    await supabase.auth.signOut();
    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  }, [supabase, router]);

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className={cn("flex items-center gap-2 p-4 border-b border-white/10", collapsed && "lg:justify-center")}>
        <div className="relative grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-400 shadow-lg shadow-indigo-500/30 flex-shrink-0">
          <BrainCircuit className="h-5 w-5 text-white" />
        </div>
        {(!collapsed || mobileOpen) && <span className="crm-title text-lg font-semibold text-white">OPC Suite</span>}
        {/* Mobile close button */}
        {mobileOpen && (
          <button onClick={onMobileClose} className="ml-auto p-1.5 rounded-lg hover:bg-white/10 lg:hidden">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-2 overflow-y-auto overscroll-contain">
        {visibleGroups.map((group) => (
          <div key={group.id} className="mb-3 last:mb-0">
            {group.label && (!collapsed || mobileOpen) && (
              <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500/80">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={process.env.NODE_ENV === "production"}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all active:scale-[0.98]",
                      isActive
                        ? "bg-white/12 text-white shadow-inner shadow-indigo-300/20"
                        : "text-slate-300/80 hover:bg-white/8 hover:text-white",
                      collapsed && !mobileOpen && "lg:justify-center lg:px-2"
                    )}
                    title={collapsed && !mobileOpen ? item.label : undefined}
                  >
                    <item.icon className={cn("h-5 w-5 flex-shrink-0", isActive ? "text-indigo-300" : "text-slate-400 group-hover:text-sky-300")} />
                    {(!collapsed || mobileOpen) && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom controls */}
      <div className="space-y-1 border-t border-white/10 p-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleSignOut}
          className={cn(
            "w-full rounded-xl text-slate-300 hover:bg-white/10 hover:text-white min-h-[44px]",
            collapsed && !mobileOpen ? "lg:justify-center lg:px-2" : "justify-start gap-3"
          )}
        >
          <LogOut className="h-4 w-4 flex-shrink-0" />
          {(!collapsed || mobileOpen) && "Sign Out"}
        </Button>
        {/* Collapse toggle — desktop only */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCollapsed(!collapsed)}
          className="w-full justify-center rounded-xl text-slate-500 hover:bg-white/10 hover:text-slate-300 hidden lg:flex"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col h-[100dvh] border-r border-indigo-950/50 bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 text-slate-100 transition-all duration-300",
          collapsed ? "w-16" : "w-64"
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={onMobileClose}
          />
          {/* Drawer */}
          <aside className="absolute inset-y-0 left-0 w-72 flex flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 text-slate-100 shadow-2xl animate-in slide-in-from-left duration-300">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
