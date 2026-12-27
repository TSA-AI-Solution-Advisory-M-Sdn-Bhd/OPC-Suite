"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

export interface CompanyInfo {
  company_name: string;
  company_logo_url: string | null;
  company_address: string | null;
  company_phone: string | null;
  company_email: string | null;
  company_registration: string | null;
  company_tax_id: string | null;
}

const CACHE_KEY = "opc_company_info_cache";
const CACHE_TTL = 5 * 60 * 1000;

function readCache(): CompanyInfo | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) return null;
    return data as CompanyInfo;
  } catch {
    return null;
  }
}

function writeCache(data: CompanyInfo) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() }));
  } catch { /* ignore */ }
}

export function invalidateCompanyInfoCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
}

const DEFAULT_COMPANY: CompanyInfo = {
  company_name: "My Company",
  company_logo_url: null,
  company_address: null,
  company_phone: null,
  company_email: null,
  company_registration: null,
  company_tax_id: null,
};

export function useCompanyInfo() {
  const [info, setInfo] = useState<CompanyInfo>(readCache() ?? DEFAULT_COMPANY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cached = readCache();
    if (cached) {
      setInfo(cached);
      setLoading(false);
      return;
    }

    async function load() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const { data } = await supabase
        .from("user_profiles")
        .select("company_name, company_logo_url, company_address, company_phone, company_email, company_registration, company_tax_id")
        .eq("id", user.id)
        .single();

      if (data) {
        const ci: CompanyInfo = {
          company_name: data.company_name || "My Company",
          company_logo_url: data.company_logo_url || null,
          company_address: data.company_address || null,
          company_phone: data.company_phone || null,
          company_email: data.company_email || null,
          company_registration: data.company_registration || null,
          company_tax_id: data.company_tax_id || null,
        };
        setInfo(ci);
        writeCache(ci);
      }
      setLoading(false);
    }
    load();
  }, []);

  return { ...info, loading };
}
