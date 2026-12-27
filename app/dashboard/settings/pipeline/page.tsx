"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Plus, Trash2, GripVertical, Save, ArrowLeft, ExternalLink } from "lucide-react";
import { toast } from "sonner";

// Mirror the DB row shape (color and order_index can be null when migrated
// from older pipelines), but treat them as required on the client by falling
// back to defaults at render time.
interface Stage {
  id?: string;
  name: string;
  color: string | null;
  order_index: number | null;
  type: "lead" | "deal" | "sales_order" | string | null;
}

const COLORS = [
  "#6366F1", "#3B82F6", "#10B981", "#F59E0B",
  "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6",
];

export default function PipelineStagesPage() {
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"lead" | "deal" | "sales_order">("lead");
  const [leadStages, setLeadStages] = useState<Stage[]>([]);
  const [dealStages, setDealStages] = useState<Stage[]>([]);
  const [soStages, setSoStages] = useState<Stage[]>([]);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from("pipeline_stages")
        .select("*")
        .eq("user_id", user.id)
        .order("order_index");

      setLeadStages((data ?? []).filter((s) => s.type === "lead"));
      setDealStages((data ?? []).filter((s) => s.type === "deal"));
      setSoStages((data ?? []).filter((s) => s.type === "sales_order"));
    }
    load();
  }, []);

  const stages = activeTab === "lead" ? leadStages : activeTab === "deal" ? dealStages : soStages;
  const setStages = activeTab === "lead" ? setLeadStages : activeTab === "deal" ? setDealStages : setSoStages;

  function addStage() {
    setStages((prev) => [
      ...prev,
      {
        name: "New Stage",
        color: COLORS[prev.length % COLORS.length],
        order_index: prev.length,
        type: activeTab,
      },
    ]);
  }

  function removeStage(index: number) {
    setStages((prev) =>
      prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, order_index: i }))
    );
  }

  function updateStage(index: number, field: keyof Stage, value: string | number) {
    setStages((prev) =>
      prev.map((s, i) => (i === index ? { ...s, [field]: value } : s))
    );
  }

  function moveStage(index: number, direction: -1 | 1) {
    const newStages = [...stages];
    const target = index + direction;
    if (target < 0 || target >= newStages.length) return;
    [newStages[index], newStages[target]] = [newStages[target], newStages[index]];
    setStages(newStages.map((s, i) => ({ ...s, order_index: i })));
  }

  async function saveStages() {
    if (stages.some((s) => !s.name.trim())) {
      toast.error("Stage names cannot be empty");
      return;
    }

    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        toast.error("You are not signed in");
        return;
      }

      // Stages live under a parent `pipelines` row. For OPC users we keep
      // exactly one pipeline per type ("default lead pipeline", "default deal
      // pipeline", "default sales_order pipeline") and reuse it for every save.
      const pipelineName = `default ${activeTab}`;
      const { data: existingPipeline, error: fetchPipelineError } = await supabase
        .from("pipelines")
        .select("id")
        .eq("user_id", user.id)
        .eq("name", pipelineName)
        .maybeSingle();
      if (fetchPipelineError) throw fetchPipelineError;

      let pipelineId = existingPipeline?.id ?? null;
      if (!pipelineId) {
        const { data: created, error: createPipelineError } = await supabase
          .from("pipelines")
          .insert({ user_id: user.id, name: pipelineName })
          .select("id")
          .single();
        if (createPipelineError) throw createPipelineError;
        pipelineId = created?.id ?? null;
      }
      if (!pipelineId) throw new Error("Failed to resolve pipeline id");

      const { error: deleteError } = await supabase
        .from("pipeline_stages")
        .delete()
        .eq("user_id", user.id)
        .eq("type", activeTab);
      if (deleteError) throw deleteError;

      if (stages.length > 0) {
        const { error: insertError } = await supabase.from("pipeline_stages").insert(
          stages.map((s, i) => ({
            user_id: user.id,
            pipeline_id: pipelineId!,
            name: s.name.trim(),
            color: s.color,
            order_index: i,
            position: i,
            type: activeTab,
          }))
        );
        if (insertError) throw insertError;
      }

      // Reload from DB so any newly-created ids are reflected in the UI.
      const { data: refreshed } = await supabase
        .from("pipeline_stages")
        .select("*")
        .eq("user_id", user.id)
        .order("order_index");
      setLeadStages((refreshed ?? []).filter((s) => s.type === "lead"));
      setDealStages((refreshed ?? []).filter((s) => s.type === "deal"));
      setSoStages((refreshed ?? []).filter((s) => s.type === "sales_order"));

      const moduleHref =
        activeTab === "lead"
          ? "/dashboard/leads"
          : activeTab === "deal"
            ? "/dashboard/deals"
            : "/dashboard/sales-pipeline";
      const moduleLabel =
        activeTab === "lead"
          ? "Leads"
          : activeTab === "deal"
            ? "Deals"
            : "Sales Pipeline";

      toast.success(`Saved ${stages.length} ${activeTab.replace("_", " ")} stage${stages.length === 1 ? "" : "s"}`, {
        description: `Open ${moduleLabel} to see the new pipeline.`,
        action: { label: `Open ${moduleLabel}`, onClick: () => window.open(moduleHref, "_self") },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save pipeline stages";
      toast.error(message);
    } finally {
      setSaving(false);
    }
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
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Pipeline Stages</h1>
        <p className="mt-1 text-sm text-slate-500">
          Stages here drive the kanban boards on Leads, Deals and Sales Pipeline. Save changes and the
          board updates instantly — open it from the toast notification.
        </p>
      </div>

      <div className="flex gap-2">
        {([
          { key: "lead", label: "Leads kanban" },
          { key: "deal", label: "Deals kanban" },
          { key: "sales_order", label: "Sales pipeline kanban" },
        ] as const).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              activeTab === tab.key
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-sm text-slate-700">
            {activeTab === "lead" ? "Lead" : activeTab === "deal" ? "Deal" : "Sales Order"} Stages
          </CardTitle>
          <Link
            href={
              activeTab === "lead"
                ? "/dashboard/leads"
                : activeTab === "deal"
                  ? "/dashboard/deals"
                  : "/dashboard/sales-pipeline"
            }
            target="_blank"
            className="flex items-center gap-1 text-xs text-blue-600 hover:underline"
          >
            Open kanban <ExternalLink className="w-3 h-3" />
          </Link>
        </CardHeader>
        <CardContent className="space-y-2">
          {stages.map((stage, i) => (
            <div
              key={i}
              className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 bg-slate-50"
            >
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => moveStage(i, -1)}
                  disabled={i === 0}
                  className="text-slate-300 hover:text-slate-500 disabled:opacity-20 text-xs leading-none"
                >
                  ▲
                </button>
                <GripVertical className="w-4 h-4 text-slate-300" />
                <button
                  onClick={() => moveStage(i, 1)}
                  disabled={i === stages.length - 1}
                  className="text-slate-300 hover:text-slate-500 disabled:opacity-20 text-xs leading-none"
                >
                  ▼
                </button>
              </div>

              <div
                className="w-4 h-4 rounded-full shrink-0 border-2 border-white shadow"
                style={{ backgroundColor: stage.color ?? "#94a3b8" }}
              />

              <Input
                value={stage.name}
                onChange={(e) => updateStage(i, "name", e.target.value)}
                className="flex-1 h-8 text-sm"
              />

              <div className="flex gap-1">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => updateStage(i, "color", c)}
                    className={`w-5 h-5 rounded-full transition-transform ${
                      stage.color === c
                        ? "scale-125 ring-2 ring-offset-1 ring-slate-400"
                        : "hover:scale-110"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <Badge variant="secondary" className="text-xs shrink-0">
                {i + 1}
              </Badge>

              <button
                onClick={() => removeStage(i)}
                className="text-slate-300 hover:text-red-500 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}

          {stages.length === 0 && (
            <div className="text-center py-8 text-slate-400 text-sm">
              No stages yet. Add your first stage below.
            </div>
          )}

          <button
            onClick={addStage}
            className="w-full flex items-center justify-center gap-2 p-2.5 rounded-lg border border-dashed border-slate-200 text-slate-400 hover:border-blue-300 hover:text-blue-500 transition-colors text-sm"
          >
            <Plus className="w-4 h-4" />
            Add Stage
          </button>
        </CardContent>
      </Card>

      <Button onClick={saveStages} disabled={saving}>
        {saving ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Saving...
          </>
        ) : (
          <>
            <Save className="w-4 h-4 mr-2" />
            Save Stages
          </>
        )}
      </Button>
    </div>
  );
}
