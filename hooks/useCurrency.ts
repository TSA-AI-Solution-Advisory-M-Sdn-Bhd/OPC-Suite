"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getCurrencyForCountry } from "@/lib/constants/countries";

const LS_KEY = "opc_default_currency";
const FALLBACK = "USD";

export function useCurrency() {
  const [currency, setCurrency] = useState<string>(() => {
    if (typeof window === "undefined") return FALLBACK;
    try { return localStorage.getItem(LS_KEY) ?? FALLBACK; } catch { return FALLBACK; }
  });

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("default_currency, country_code")
        .eq("id", user.id)
        .single();
      const dbCurrency = data?.default_currency;
      const countryCurrency = data?.country_code ? getCurrencyForCountry(data.country_code) : null;
      const resolved = dbCurrency || countryCurrency || FALLBACK;
      setCurrency(resolved);
      try { localStorage.setItem(LS_KEY, resolved); } catch { /* ignore */ }
    }
    load();
  }, []);

  return currency;
}
