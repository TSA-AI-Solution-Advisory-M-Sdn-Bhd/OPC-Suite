/**
 * Pipeline stage resolution shared by the deal routes.
 *
 * The dashboard always sends a `stage_id` because it renders the board columns
 * itself. API and MCP callers only know stage *names* ("Qualified") — or
 * nothing at all — so rejecting them with "stage_id is required" made it
 * impossible to create or move a deal from an agent.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface StageResolution {
  stageId?: string;
  error?: string;
}

/**
 * Resolve a deal's pipeline stage, in order of specificity:
 *   1. an explicit `stageId`
 *   2. `stage` matched as a UUID, then case-insensitively by name
 *   3. the first stage of the workspace's deal pipeline (only when
 *      `fallbackToFirst` — an update with neither field should be a no-op,
 *      not a silent move back to the start of the board)
 *
 * Returns `{ error }` rather than throwing so callers can answer 400 with an
 * actionable message instead of leaking a foreign-key violation.
 */
export async function resolveDealStage(
  supabase: SupabaseClient,
  userId: string,
  stageId: unknown,
  stage: unknown,
  { fallbackToFirst = true }: { fallbackToFirst?: boolean } = {}
): Promise<StageResolution> {
  return resolveStage(supabase, userId, stageId, stage, "deal", { fallbackToFirst });
}

/**
 * The same resolution for any pipeline type. Sales orders have their own
 * user-defined stages (Settings → Pipeline → "Sales pipeline kanban"), which is
 * how a workspace models a flow the built-in statuses do not describe.
 */
export async function resolveStage(
  supabase: SupabaseClient,
  userId: string,
  stageId: unknown,
  stage: unknown,
  type: "deal" | "lead" | "sales_order",
  { fallbackToFirst = true }: { fallbackToFirst?: boolean } = {}
): Promise<StageResolution> {
  if (typeof stageId === "string" && stageId.trim()) {
    return { stageId: stageId.trim() };
  }

  const hasStageHint = typeof stage === "string" && stage.trim().length > 0;
  if (!hasStageHint && !fallbackToFirst) return {};

  const { data: stages } = await supabase
    .from("pipeline_stages")
    .select("id, name, order_index, type")
    .eq("user_id", userId)
    .eq("type", type)
    .order("order_index", { ascending: true });

  const candidates = (stages ?? []) as { id: string; name: string }[];
  if (candidates.length === 0) {
    return {
      error:
        `This workspace has no ${type.replace("_", " ")} pipeline stages yet. Create them under Settings → Pipeline first.`,
    };
  }

  if (hasStageHint) {
    const wanted = (stage as string).trim();
    if (UUID_RE.test(wanted)) {
      const byId = candidates.find((c) => c.id === wanted);
      if (byId) return { stageId: byId.id };
      return { error: `No ${type.replace("_", " ")} pipeline stage with id ${wanted}` };
    }
    const byName = candidates.find(
      (c) => (c.name ?? "").toLowerCase() === wanted.toLowerCase()
    );
    if (byName) return { stageId: byName.id };
    return {
      error: `Unknown pipeline stage "${wanted}". Available stages: ${candidates
        .map((c) => c.name)
        .join(", ")}`,
    };
  }

  return { stageId: candidates[0].id };
}
