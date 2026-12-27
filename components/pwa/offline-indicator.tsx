"use client";

import { useState, useEffect } from "react";
import { WifiOff } from "lucide-react";

// Single source of truth: the `/api/health` round-trip. `navigator.onLine`
// is intentionally NOT trusted as authoritative here — on macOS Sequoia
// and inside several corporate VPN clients it gets stuck at `false` even
// while every fetch on the page works fine. The previous version of this
// component short-circuited on `!navigator.onLine` and that produced a
// permanently stuck banner for those users.
//
// `navigator.onLine` and the `online`/`offline` events are still useful
// as HINTS — they trigger an immediate probe rather than waiting for the
// next interval — but the probe result is what flips the banner state.
//
// The probe uses `cache: "no-store"` and the SW explicitly bypasses
// `/api/health` (see public/sw.js), so every check is a true round-trip.
//
// CONSECUTIVE_FAILS = 2 means the banner has up to ~PING_INTERVAL_MS
// of latency before it surfaces a real outage — acceptable trade-off
// for not flashing on every Wi-Fi roam.
const PING_INTERVAL_MS = 30_000;
const PING_TIMEOUT_MS = 5_000;
const CONSECUTIVE_FAILS = 2;

async function probeHealth(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), PING_TIMEOUT_MS);
    const res = await fetch("/api/health", {
      cache: "no-store",
      signal: ctrl.signal,
    });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

export function OfflineIndicator() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let failStreak = 0;
    let cancelled = false;

    async function check() {
      // Always probe — never trust navigator.onLine === false directly.
      // The probe is the only signal that maps 1:1 to "can this tab
      // actually reach our server right now".
      const ok = await probeHealth();
      if (cancelled) return;
      if (ok) {
        failStreak = 0;
        setOffline(false);
      } else {
        failStreak += 1;
        if (failStreak >= CONSECUTIVE_FAILS) setOffline(true);
      }
    }

    check();

    const interval = setInterval(check, PING_INTERVAL_MS);
    // online/offline events are HINTS to re-probe sooner, not authoritative.
    // Setting offline=true on the offline event would re-introduce the
    // exact macOS bug we're trying to defeat.
    const onNetworkEvent = () => check();
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    window.addEventListener("online", onNetworkEvent);
    window.addEventListener("offline", onNetworkEvent);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("online", onNetworkEvent);
      window.removeEventListener("offline", onNetworkEvent);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[70] bg-amber-500 text-white text-center py-1.5 text-xs font-medium flex items-center justify-center gap-1.5 shadow-md">
      <WifiOff className="h-3.5 w-3.5" />
      You are offline — some features may be unavailable
    </div>
  );
}
