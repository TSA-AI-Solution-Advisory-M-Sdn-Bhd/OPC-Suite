"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Save, Loader2, User, ArrowLeft, Check, Search, MapPin, Lock, Building2, ExternalLink, Eye, EyeOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getAllPayrollCapabilities } from "@/modules/payroll/adapters";
import { DeleteAccountDialog } from "@/components/account/DeleteAccountDialog";

const PAYROLL_COUNTRIES = getAllPayrollCapabilities();
const ALL_COUNTRIES: { code: string; name: string; flag: string }[] = [
  ...PAYROLL_COUNTRIES.map((c) => ({ code: c.country_code, name: c.country_name, flag: c.flag })),
  { code: "PH", name: "Philippines", flag: "🇵🇭" }, { code: "VN", name: "Vietnam", flag: "🇻🇳" },
  { code: "KR", name: "South Korea", flag: "🇰🇷" }, { code: "TW", name: "Taiwan", flag: "🇹🇼" },
  { code: "HK", name: "Hong Kong", flag: "🇭🇰" }, { code: "NZ", name: "New Zealand", flag: "🇳🇿" },
  { code: "CA", name: "Canada", flag: "🇨🇦" }, { code: "FR", name: "France", flag: "🇫🇷" },
  { code: "AE", name: "UAE", flag: "🇦🇪" }, { code: "SA", name: "Saudi Arabia", flag: "🇸🇦" },
  { code: "BR", name: "Brazil", flag: "🇧🇷" }, { code: "MX", name: "Mexico", flag: "🇲🇽" },
].filter((c, i, arr) => arr.findIndex((x) => x.code === c.code) === i)
  .sort((a, b) => a.name.localeCompare(b.name));

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function ProfileSettingsPage() {
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Lang pref lives in /dashboard/settings/ai now (single source of truth);
  // this page only owns display_name + country_code.
  const [profile, setProfile] = useState({ display_name: "", country_code: "MY" });
  const [email, setEmail] = useState("");
  const [countrySearch, setCountrySearch] = useState("");
  const [showCountryPicker, setShowCountryPicker] = useState(false);

  const filteredCountries = countrySearch
    ? ALL_COUNTRIES.filter((c) =>
        c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
        c.code.toLowerCase().includes(countrySearch.toLowerCase())
      )
    : ALL_COUNTRIES;

  const currentCountry = ALL_COUNTRIES.find((c) => c.code === profile.country_code);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email ?? "");

      const { data } = await supabase
        .from("user_profiles")
        .select("full_name, country_code")
        .eq("id", user.id)
        .single();

      if (data)
        setProfile({
          display_name: data.full_name ?? "",
          country_code: data.country_code ?? "MY",
        });
    }
    load();
  }, []);

  async function handleSave() {
    setSaving(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    await supabase
      .from("user_profiles")
      .upsert({
        id: user.id,
        full_name: profile.display_name,
        country_code: profile.country_code,
      }, { onConflict: "id" });

    setSaving(false);
    setSaved(true);
    toast.success("Profile saved. Payroll & tax compliance updated for " + (currentCountry?.name ?? profile.country_code));
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/settings"
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Profile</h1>
        <p className="mt-1 text-sm text-slate-500">Your personal information and preferences</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <User className="w-4 h-4" />
            Personal Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white text-xl font-bold">
              {getInitials(profile.display_name || "U")}
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                {profile.display_name || "Your Name"}
              </div>
              <div className="text-sm text-slate-400">{email}</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Display Name</Label>
            <Input
              value={profile.display_name}
              onChange={(e) =>
                setProfile((p) => ({ ...p, display_name: e.target.value }))
              }
              placeholder="Your name"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={email} disabled className="bg-slate-50" />
            <p className="text-xs text-slate-400">Email cannot be changed here</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <MapPin className="w-4 h-4" />
            Business Country
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-slate-500">This determines your payroll statutory deductions, tax compliance rules, and default currency.</p>

          {currentCountry && !showCountryPicker ? (
            <div className="flex items-center gap-3 p-3 rounded-xl border border-indigo-200 bg-indigo-50">
              <span className="text-2xl">{currentCountry.flag}</span>
              <div className="flex-1">
                <div className="font-medium text-sm text-slate-900">{currentCountry.name}</div>
                <div className="text-xs text-slate-500">{currentCountry.code}</div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setShowCountryPicker(true)}>Change</Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  className="pl-9"
                  placeholder="Search country…"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
                {filteredCountries.map((c) => (
                  <button
                    key={c.code}
                    onClick={() => { setProfile((p) => ({ ...p, country_code: c.code })); setShowCountryPicker(false); setCountrySearch(""); }}
                    className={`text-left flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                      profile.country_code === c.code
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
                    }`}
                  >
                    <span>{c.flag}</span>
                    <span>{c.name}</span>
                    {profile.country_code === c.code && <Check className="h-3.5 w-3.5 ml-auto text-indigo-600" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving}>
        {saving ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Saving...
          </>
        ) : saved ? (
          <>
            <Check className="w-4 h-4 mr-2" />
            Saved!
          </>
        ) : (
          <>
            <Save className="w-4 h-4 mr-2" />
            Save Changes
          </>
        )}
      </Button>

      <ChangePasswordCard />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Building2 className="w-4 h-4" />
            Company Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-500 mb-3">
            Set up your company logo, address, and registration details. This information appears on all generated documents — invoices, sales orders, purchase orders, payslips, and emails.
          </p>
          <Link href="/dashboard/settings/letterhead">
            <Button variant="outline" size="sm" className="gap-2">
              <ExternalLink className="w-3.5 h-3.5" />
              Manage Company Letterhead
            </Button>
          </Link>
        </CardContent>
      </Card>

      <DangerZoneCard email={email} />
    </div>
  );
}

function DangerZoneCard({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="border-red-200">
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2 text-red-600">
          <Trash2 className="w-4 h-4" />
          Delete Account
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-slate-500 mb-3">
          Permanently delete your account and all of its data. This cannot be undone.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
          onClick={() => setOpen(true)}
          disabled={!email}
        >
          Delete My Account
        </Button>
        <DeleteAccountDialog open={open} onOpenChange={setOpen} userEmail={email} />
      </CardContent>
    </Card>
  );
}

function ChangePasswordCard() {
  const supabase = createClient();
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  async function handleChangePassword() {
    if (!currentPw.trim()) { toast.error("Please enter your current password"); return; }
    if (newPw.length < 6) { toast.error("New password must be at least 6 characters"); return; }
    if (newPw !== confirmPw) { toast.error("Passwords do not match"); return; }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) throw new Error("No user session");

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPw,
      });
      if (signInErr) { toast.error("Current password is incorrect"); setSaving(false); return; }

      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) throw error;

      toast.success("Password updated successfully");
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Lock className="w-4 h-4" />
          Change Password
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label>Current Password</Label>
          <div className="relative">
            <Input
              type={showCurrent ? "text" : "password"}
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              placeholder="Enter current password"
            />
            <button type="button" onClick={() => setShowCurrent(!showCurrent)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>New Password</Label>
          <div className="relative">
            <Input
              type={showNew ? "text" : "password"}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="At least 6 characters"
            />
            <button type="button" onClick={() => setShowNew(!showNew)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Confirm New Password</Label>
          <Input
            type="password"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="Re-enter new password"
          />
        </div>
        <Button onClick={handleChangePassword} disabled={saving || !currentPw || !newPw || !confirmPw} variant="outline">
          {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Updating...</> : "Update Password"}
        </Button>
      </CardContent>
    </Card>
  );
}
