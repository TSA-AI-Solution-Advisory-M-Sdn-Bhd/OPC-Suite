"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, Loader2, CalendarClock, Save } from "lucide-react";

interface ServicePlanningSettings {
  service_types: string[];
  default_duration_minutes: number;
  default_priority: string;
  default_service_type: string;
}

const DEFAULTS: ServicePlanningSettings = {
  service_types: ["installation", "maintenance", "consultation", "training", "support", "other"],
  default_duration_minutes: 60,
  default_priority: "normal",
  default_service_type: "other",
};

export default function ServicePlanningSettingsPage() {
  const supabase = createClient();
  const [settings, setSettings] = useState<ServicePlanningSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newType, setNewType] = useState("");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("module_settings")
        .eq("id", user.id)
        .single();

      const sp = ((data?.module_settings ?? {}) as Record<string, unknown>)
        .service_planning_config as Partial<ServicePlanningSettings> | undefined;
      if (sp) {
        setSettings({ ...DEFAULTS, ...sp });
      }
      setLoading(false);
    }
    load();
  }, [supabase]);

  const handleSave = async () => {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("module_settings")
      .eq("id", user.id)
      .single();

    const current = (profile?.module_settings ?? {}) as Record<string, unknown>;
    const { error } = await supabase
      .from("user_profiles")
      .update({
        module_settings: {
          ...current,
          service_planning_config: settings,
        },
      } as never)
      .eq("id", user.id);

    if (error) {
      toast.error("Failed to save");
    } else {
      toast.success("Settings saved");
    }
    setSaving(false);
  };

  const addType = () => {
    const val = newType.trim().toLowerCase();
    if (!val) return;
    if (settings.service_types.includes(val)) {
      toast.error("Type already exists");
      return;
    }
    setSettings((prev) => ({
      ...prev,
      service_types: [...prev.service_types, val],
    }));
    setNewType("");
  };

  const removeType = (type: string) => {
    setSettings((prev) => ({
      ...prev,
      service_types: prev.service_types.filter((t) => t !== type),
      default_service_type: prev.default_service_type === type ? "other" : prev.default_service_type,
    }));
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings">
          <Button variant="ghost" size="icon" className="rounded-xl">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-blue-600" />
            Service Planning Settings
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure service types, default durations, and preferences
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Service Types</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {settings.service_types.map((type) => (
              <Badge key={type} variant="outline" className="gap-1 px-3 py-1.5 text-sm">
                {type.charAt(0).toUpperCase() + type.slice(1)}
                <button
                  onClick={() => removeType(type)}
                  className="ml-1 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </Badge>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="New service type..."
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addType()}
              className="flex-1"
            />
            <Button variant="outline" size="sm" onClick={addType} className="gap-1">
              <Plus className="w-3.5 h-3.5" /> Add
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Defaults</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Default Duration (minutes)</Label>
            <Input
              type="number"
              min={15}
              step={15}
              value={settings.default_duration_minutes}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  default_duration_minutes: parseInt(e.target.value) || 60,
                }))
              }
            />
          </div>
          <div>
            <Label>Default Priority</Label>
            <select
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              value={settings.default_priority}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, default_priority: e.target.value }))
              }
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <Label>Default Service Type</Label>
            <select
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              value={settings.default_service_type}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, default_service_type: e.target.value }))
              }
            >
              {settings.service_types.map((t) => (
                <option key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      </div>
    </div>
  );
}
