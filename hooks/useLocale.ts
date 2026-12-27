"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Resolves the current user's preferred locale (BCP-47, e.g. "en-US",
 * "zh-CN", "de-DE"). Used by client-side formatters for money/date/number.
 *
 * Hydration flow:
 *   1. SSR + first render → fallback (`navigator.language` if available, else "en-US")
 *   2. Pulls from localStorage immediately (no flicker for repeat visitors)
 *   3. Loads from `user_profiles.locale` once auth is ready
 *
 * The reason we don't gate on the DB call: most users land on a dashboard
 * page where money is rendered immediately. Waiting 200ms for the round-
 * trip would cause a visible re-format. This 3-tier approach keeps the
 * first paint correct ~99 % of the time.
 */
const LS_KEY = "opc_locale";
const FALLBACK = "en-US";

export function useLocale(): string {
  const [locale, setLocale] = useState<string>(() => {
    if (typeof window === "undefined") return FALLBACK;
    try {
      const stored = localStorage.getItem(LS_KEY);
      if (stored) return stored;
      return navigator.language || FALLBACK;
    } catch {
      return FALLBACK;
    }
  });

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("locale")
        .eq("id", user.id)
        .single();
      const resolved = data?.locale || FALLBACK;
      setLocale(resolved);
      try { localStorage.setItem(LS_KEY, resolved); } catch { /* ignore */ }
    }
    load();
  }, []);

  return locale;
}
