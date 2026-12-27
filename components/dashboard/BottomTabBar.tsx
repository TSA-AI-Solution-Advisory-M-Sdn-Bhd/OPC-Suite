"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  Users,
  ShoppingCart,
  Search,
  MoreHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface BottomTabBarProps {
  /** Called when the More tab is tapped — opens the full sidebar drawer. */
  onMoreTap: () => void;
  /** Called when the Search tab is tapped — opens the full-screen search sheet. */
  onSearchTap: () => void;
}

const TABS = [
  {
    href: "/dashboard",
    label: "Home",
    icon: LayoutDashboard,
    match: (pathname: string) => pathname === "/dashboard",
  },
  {
    href: "/dashboard/contacts",
    label: "CRM",
    icon: Users,
    match: (pathname: string) =>
      pathname.startsWith("/dashboard/contacts") ||
      pathname.startsWith("/dashboard/deals") ||
      pathname.startsWith("/dashboard/activities") ||
      pathname.startsWith("/dashboard/notes"),
  },
  {
    href: "/dashboard/sales-orders",
    label: "Sales",
    icon: ShoppingCart,
    match: (pathname: string) =>
      pathname.startsWith("/dashboard/sales-orders") ||
      pathname.startsWith("/dashboard/quotations") ||
      pathname.startsWith("/dashboard/sales-pipeline"),
  },
] as const;

/**
 * Mobile-only bottom navigation. Sits above the safe-area inset and stays
 * hidden on `lg:` screens (≥ 1024 px) where the persistent sidebar is shown.
 *
 * Five buttons:
 *   1. Home          → /dashboard
 *   2. CRM           → /dashboard/contacts (highlighted across CRM routes)
 *   3. Sales         → /dashboard/sales-orders (highlighted across sales routes)
 *   4. Search        → opens full-viewport search sheet (callback)
 *   5. More          → opens the full sidebar drawer (callback)
 */
export function BottomTabBar({ onMoreTap, onSearchTap }: BottomTabBarProps) {
  const pathname = usePathname();
  const [pressed, setPressed] = useState<string | null>(null);

  return (
    <nav
      aria-label="Primary"
      className={cn(
        "lg:hidden fixed bottom-0 inset-x-0 z-40",
        "bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85",
        "border-t border-slate-200/80",
        "pb-[env(safe-area-inset-bottom)]"
      )}
      data-no-print
    >
      <ul className="flex h-14" data-testid="mobile-tab-bar">
        {TABS.map((tab) => {
          const isActive = tab.match(pathname);
          return (
            <li key={tab.href} className="flex flex-1">
              <Link
                href={tab.href}
                prefetch={process.env.NODE_ENV === "production"}
                onPointerDown={() => setPressed(tab.href)}
                onPointerUp={() => setPressed(null)}
                onPointerLeave={() => setPressed(null)}
                className={cn(
                  "flex-1 flex flex-col items-center justify-center gap-0.5 px-1 transition-colors",
                  isActive ? "text-indigo-600" : "text-slate-500",
                  pressed === tab.href && "bg-slate-100"
                )}
                aria-current={isActive ? "page" : undefined}
              >
                <tab.icon className={cn("h-5 w-5", isActive && "scale-110 transition-transform")} />
                <span className="text-[10px] font-medium leading-none">
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={onSearchTap}
            data-testid="mobile-search-trigger"
            onPointerDown={() => setPressed("__search")}
            onPointerUp={() => setPressed(null)}
            onPointerLeave={() => setPressed(null)}
            className={cn(
              "flex-1 flex flex-col items-center justify-center gap-0.5 px-1 transition-colors text-slate-500",
              pressed === "__search" && "bg-slate-100"
            )}
            aria-label="Search"
          >
            <Search className="h-5 w-5" />
            <span className="text-[10px] font-medium leading-none">Search</span>
          </button>
        </li>
        <li className="flex flex-1">
          <button
            type="button"
            onClick={onMoreTap}
            onPointerDown={() => setPressed("__more")}
            onPointerUp={() => setPressed(null)}
            onPointerLeave={() => setPressed(null)}
            className={cn(
              "flex-1 flex flex-col items-center justify-center gap-0.5 px-1 transition-colors text-slate-500",
              pressed === "__more" && "bg-slate-100"
            )}
            aria-label="More"
          >
            <MoreHorizontal className="h-5 w-5" />
            <span className="text-[10px] font-medium leading-none">More</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
