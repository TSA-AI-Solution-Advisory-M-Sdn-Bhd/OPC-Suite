"use client";

import { useEffect, useState } from "react";
import { Download, X, Share, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "opc_pwa_install_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Browser-fired `beforeinstallprompt` event. Only Chrome / Edge / Samsung
 * Internet expose it; Safari requires manual instructions.
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Determines whether we should ask the user to install. Returns false in
 * standalone mode (already installed) or when the user dismissed within
 * the last week.
 */
function shouldShowBanner(): boolean {
  if (typeof window === "undefined") return false;

  // Already installed?
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS-specific
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  if (isStandalone) return false;

  // Recently dismissed?
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (raw && Date.now() - Number(raw) < DISMISS_TTL_MS) return false;
  } catch {
    /* localStorage unavailable */
  }

  return true;
}

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  // iPad on iOS 13+ reports as Mac; rely on touch points.
  const isIpadOs = ua.includes("Mac") && navigator.maxTouchPoints > 1;
  return /iphone|ipod|ipad/i.test(ua) || isIpadOs;
}

/**
 * Mobile-only "Add OPC to your home screen" banner.
 *
 * - On Android / Desktop Chromium: captures `beforeinstallprompt` and invokes
 *   it on tap.
 * - On iOS Safari: shows manual instructions (Share → Add to Home Screen).
 * - Hidden in standalone mode and for 7 days after dismissal.
 * - Only renders on `<lg:` screens (≥ 1024 px assumes desktop).
 */
export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [iosHelpOpen, setIosHelpOpen] = useState(false);

  useEffect(() => {
    if (!shouldShowBanner()) return;

    const ios = detectIos();
    setIsIos(ios);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", handler as EventListener);

    // iOS never fires the event — show the banner after a short delay
    // (don't flash on first paint) so we can render the manual instructions.
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    if (ios) {
      timeoutId = setTimeout(() => setVisible(true), 1500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handler as EventListener);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, []);

  function dismiss() {
    setVisible(false);
    setIosHelpOpen(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  }

  async function handleInstall() {
    if (isIos) {
      setIosHelpOpen((p) => !p);
      return;
    }
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setVisible(false);
    }
    setDeferredPrompt(null);
  }

  if (!visible) return null;

  return (
    <>
      <div
        className={cn(
          "lg:hidden fixed left-3 right-3 z-30",
          // sits above the bottom tab bar (56 px) + safe-area
          "bottom-[calc(56px+env(safe-area-inset-bottom)+8px)]"
        )}
        role="dialog"
        aria-label="Install app"
      >
        <div className="flex items-center gap-3 rounded-2xl border border-indigo-200 bg-white p-3 shadow-lg shadow-indigo-200/40">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white">
            <Download className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-800">Install OPC</p>
            <p className="text-[11px] text-slate-500 truncate">
              {isIos
                ? "Tap to see how to add it to your Home Screen"
                : "Faster access. Works offline."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleInstall}
            className="shrink-0 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 min-h-[36px]"
          >
            Install
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="shrink-0 grid h-9 w-9 place-items-center rounded-xl text-slate-400 hover:bg-slate-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* iOS manual help */}
        {isIos && iosHelpOpen && (
          <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Add to Home Screen
            </p>
            <ol className="space-y-2 text-xs text-slate-600">
              <li className="flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">1</span>
                Tap the <Share className="inline h-3.5 w-3.5 mx-0.5" /> Share button in Safari
              </li>
              <li className="flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">2</span>
                Scroll and tap <Plus className="inline h-3.5 w-3.5 mx-0.5" /> Add to Home Screen
              </li>
              <li className="flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">3</span>
                Tap Add — the OPC icon will appear on your Home Screen
              </li>
            </ol>
          </div>
        )}
      </div>
    </>
  );
}
