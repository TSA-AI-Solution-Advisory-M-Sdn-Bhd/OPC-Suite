"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Search, Zap, LogOut, User, Settings, ChevronDown, Menu } from "lucide-react";
import { NotificationDropdown } from "@/components/dashboard/NotificationDropdown";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

interface HeaderProps {
  userEmail?: string;
  userName?: string;
  onMenuToggle?: () => void;
  /** Opens the mobile search sheet. When omitted, the mobile search button is hidden. */
  onSearchTap?: () => void;
}

function AIKeyBadge() {
  const [keyInfo, setKeyInfo] = useState<{ hasKey: boolean; provider?: string } | null>(null);

  useEffect(() => {
    fetch("/api/settings/ai-key")
      .then((r) => r.json())
      .catch(() => ({ hasKey: false }))
      .then(setKeyInfo);
  }, []);

  if (!keyInfo) {
    return <div className="h-7 w-24 animate-pulse rounded-full bg-slate-200 hidden sm:block" />;
  }

  if (keyInfo.hasKey) {
    const providerLabel = keyInfo.provider === "anthropic" ? "Claude" : keyInfo.provider === "google" ? "Gemini" : "OpenAI";
    return (
      <Link href="/dashboard/settings/ai">
        <Badge className="flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold shadow-sm transition-opacity hover:opacity-90 bg-emerald-600 text-white">
          <Zap className="h-3 w-3" />
          <span className="hidden sm:inline">{providerLabel}</span>
          <span className="sm:hidden">{providerLabel}</span>
        </Badge>
      </Link>
    );
  }

  return (
    <Link href="/dashboard/settings/ai">
      <Badge className="flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold shadow-sm transition-opacity hover:opacity-90 bg-amber-500 text-white">
        <Zap className="h-3 w-3" />
        <span className="hidden sm:inline">Set API Key</span>
        <span className="sm:hidden">Key</span>
      </Badge>
    </Link>
  );
}

const USER_MENU_ITEMS = [
  { href: "/dashboard/settings/profile", label: "Profile", icon: User },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function Header({ userEmail, userName, onMenuToggle, onSearchTap }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut();
    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  }, [supabase, router]);

  const initials = userName
    ? userName.slice(0, 2).toUpperCase()
    : userEmail?.[0]?.toUpperCase() ?? "U";

  const displayName = userName ?? userEmail?.split("@")[0] ?? "Account";

  return (
    <div className="mx-3 sm:mx-4 mt-3 sm:mt-4 flex h-14 sm:h-16 flex-shrink-0 items-center gap-2 sm:gap-3">

      {/* Mobile hamburger */}
      <Button
        variant="ghost"
        size="icon"
        onClick={onMenuToggle}
        className="h-10 w-10 rounded-xl border border-slate-200/80 bg-white/70 shadow-sm hover:bg-white lg:hidden flex-shrink-0"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5 text-slate-600" />
      </Button>

      {/* Search — full input on tablet/desktop, icon-only on phone */}
      <div className="crm-shell hidden md:flex flex-1 items-center rounded-2xl px-3 sm:px-4 h-full min-w-0">
        <div className="relative flex-1 max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search..."
            className="h-9 sm:h-10 rounded-xl border-slate-200/70 bg-white/80 pl-9 text-sm focus-visible:ring-indigo-500"
          />
        </div>
      </div>

      {/* Mobile search trigger — opens the bottom-tab/search sheet */}
      {onSearchTap && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onSearchTap}
          className="md:hidden h-10 w-10 rounded-xl border border-slate-200/80 bg-white/70 shadow-sm hover:bg-white flex-shrink-0"
          aria-label="Search"
        >
          <Search className="h-5 w-5 text-slate-600" />
        </Button>
      )}

      {/* Spacer to push controls right on phone */}
      <div className="md:hidden flex-1 min-w-0" />

      {/* Right controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        <AIKeyBadge />

        {/* Notifications */}
        <NotificationDropdown />

        {/* User menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center gap-1.5 sm:gap-2 rounded-xl border border-slate-200/80 bg-white/70 shadow-sm px-2 sm:px-2.5 py-1.5 hover:bg-white transition-colors min-h-[44px]"
          >
            <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-sky-500 text-xs font-bold text-white shadow-md shadow-indigo-500/40 flex-shrink-0">
              {initials}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold text-slate-800 leading-none">{displayName}</p>
              {userEmail && (
                <p className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[120px]">{userEmail}</p>
              )}
            </div>
            <ChevronDown className={cn("h-3.5 w-3.5 text-slate-400 transition-transform duration-200 hidden sm:block", menuOpen && "rotate-180")} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-300/50 z-[200] overflow-hidden">
              <div className="px-4 py-3 bg-gradient-to-br from-indigo-50 to-sky-50 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-sky-500 text-xs font-bold text-white flex-shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">{displayName}</p>
                    {userEmail && (
                      <p className="text-[10px] text-slate-400 truncate">{userEmail}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="py-1.5">
                {USER_MENU_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors min-h-[44px]"
                  >
                    <item.icon className="h-4 w-4 text-slate-400" />
                    {item.label}
                  </Link>
                ))}
              </div>

              <div className="border-t border-slate-100 py-1.5">
                <button
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors min-h-[44px]"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
