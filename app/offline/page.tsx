import { WifiOff, BrainCircuit } from "lucide-react";
import type { Metadata } from "next";
import { RetryButton } from "./retry-button";

export const metadata: Metadata = {
  title: "Offline",
};

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-6 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-400 mb-6">
        <BrainCircuit className="h-8 w-8 text-white" />
      </div>
      <div className="grid h-14 w-14 place-items-center rounded-full bg-amber-100 dark:bg-amber-900/30 mb-4">
        <WifiOff className="h-7 w-7 text-amber-600 dark:text-amber-400" />
      </div>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
        You&apos;re Offline
      </h1>
      <p className="text-slate-500 dark:text-slate-400 max-w-sm mb-8 text-sm leading-relaxed">
        OPC Suite needs an internet connection to sync your data.
        Check your network and try again.
      </p>
      <RetryButton />
      <p className="mt-6 text-xs text-slate-400">
        Previously visited pages may still be available from cache.
      </p>
    </div>
  );
}
