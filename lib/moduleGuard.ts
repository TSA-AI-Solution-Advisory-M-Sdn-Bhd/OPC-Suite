import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { mergeModuleSettings, type ModuleKey } from "@/lib/constants/modules";

/**
 * Server-side module access guard.
 * Call at the top of a page server component.
 * Redirects to /dashboard if the module is disabled for the user.
 */
export async function requireModule(moduleKey: ModuleKey) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("user_profiles")
    .select("module_settings")
    .eq("id", user.id)
    .maybeSingle();

  const settings = mergeModuleSettings(data?.module_settings as Record<string, boolean> | null);

  if (settings[moduleKey] === false) {
    redirect("/dashboard?module_disabled=1");
  }
}
