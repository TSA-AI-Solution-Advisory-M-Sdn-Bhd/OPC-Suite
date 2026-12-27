"use client";

import { useState, useCallback } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Header } from "@/components/dashboard/header";
import { BottomTabBar } from "@/components/dashboard/BottomTabBar";
import { MobileSearchSheet } from "@/components/dashboard/MobileSearchSheet";
import { InstallPwaBanner } from "@/components/dashboard/InstallPwaBanner";

interface DashboardShellProps {
  userEmail?: string;
  userName?: string;
  children: React.ReactNode;
}

export function DashboardShell({ userEmail, userName, children }: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const handleMobileClose = useCallback(() => setMobileOpen(false), []);
  const handleMenuToggle = useCallback(() => setMobileOpen((p) => !p), []);
  const handleSearchOpen = useCallback(() => setSearchOpen(true), []);

  return (
    <div
      className="flex h-[100dvh] overflow-hidden bg-transparent"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      <Sidebar
        mobileOpen={mobileOpen}
        onMobileClose={handleMobileClose}
      />
      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <Header
          userEmail={userEmail}
          userName={userName}
          onMenuToggle={handleMenuToggle}
          onSearchTap={handleSearchOpen}
        />
        {/*
          Bottom padding reserves space for the mobile bottom tab bar (h-14 = 56px)
          plus the iOS safe-area inset. Hidden on `lg:` where the tab bar isn't
          rendered.
        */}
        <main
          className="flex-1 overflow-y-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-[calc(56px+env(safe-area-inset-bottom)+12px)] lg:pb-6"
          data-allow-select
        >
          {children}
        </main>
      </div>

      <BottomTabBar
        onMoreTap={() => setMobileOpen(true)}
        onSearchTap={handleSearchOpen}
      />
      <MobileSearchSheet open={searchOpen} onOpenChange={setSearchOpen} />
      <InstallPwaBanner />
    </div>
  );
}
