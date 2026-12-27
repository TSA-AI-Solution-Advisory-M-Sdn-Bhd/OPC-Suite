import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * Self-serve account deletion.
 *
 * The user-facing flow:
 *   1. Click "Delete My Account" in Settings → modal opens.
 *   2. User types their email and ticks "I understand this is permanent".
 *   3. Client calls DELETE /api/account with `{ confirmation_email, reason? }`.
 *
 * Server-side responsibilities (in order):
 *   1. Re-verify session.
 *   2. Validate `confirmation_email === user.email` (case-insensitive).
 *   3. Best-effort cleanup of the user's Storage prefix in the
 *      `user-documents` bucket (the auth.users cascade deletes the
 *      `documents` rows but does NOT touch the bucket — those would
 *      become orphaned objects).
 *   4. Insert an `account_deletions` audit row BEFORE deleting auth.user
 *      so we have proof even if the auth delete races.
 *   5. `admin.auth.admin.deleteUser(...)` — cascades through every domain
 *      table that references auth.users(id) ON DELETE CASCADE.
 *
 * After success the client should call `supabase.auth.signOut()` and
 * redirect to `/login?deleted=1` (the one-shot toast there confirms it).
 */

export async function DELETE(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Parse confirmation payload.
  let body: {
    confirmation_email?: unknown;
    reason?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const confirmationEmail =
    typeof body.confirmation_email === "string"
      ? body.confirmation_email.trim().toLowerCase()
      : "";
  const userEmail = (user.email ?? "").trim().toLowerCase();

  if (!confirmationEmail || !userEmail || confirmationEmail !== userEmail) {
    return NextResponse.json(
      { error: "Email confirmation does not match the account email." },
      { status: 400 }
    );
  }

  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : null;

  const admin = getAdminClient();

  const { data: profile } = await admin
    .from("user_profiles")
    .select("full_name, storage_used_bytes")
    .eq("id", user.id)
    .maybeSingle();

  const profileRow = profile as
    | { full_name?: string | null; storage_used_bytes?: number | null }
    | null;

  // ── Best-effort Storage cleanup ────────────────────────────────────────
  // All user-scoped paths in user-documents start with `${userId}/`.
  // We list and remove in batches; the auth cascade only deletes the
  // metadata rows (`documents`, `document_folders`), not bucket objects.
  const { count: documentCountBeforeDelete } = await admin
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  await purgeBucketPrefix(admin, "user-documents", user.id);

  // ── Write audit row BEFORE auth delete ─────────────────────────
  const ipAddress =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;
  const userAgent = req.headers.get("user-agent") || null;

  await admin.from("account_deletions").insert({
    user_id: user.id,
    email: user.email ?? null,
    full_name: profileRow?.full_name ?? null,
    storage_used_bytes: profileRow?.storage_used_bytes ?? null,
    document_count: documentCountBeforeDelete ?? null,
    reason,
    initiated_by: "self",
    ip_address: ipAddress,
    user_agent: userAgent,
  });

  // ── Hard delete via Supabase Auth admin API ────────────────────
  const { error: deleteErr } = await admin.auth.admin.deleteUser(user.id);
  if (deleteErr) {
    console.error("[account/delete] auth.admin.deleteUser failed:", deleteErr);
    return NextResponse.json(
      {
        error: "AUTH_DELETE_FAILED",
        message:
          deleteErr.message ??
          "Failed to delete account. Please contact support.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    redirect_url: "/login?deleted=1",
  });
}

/**
 * Recursively list and remove every object under `${prefix}/...` in a
 * bucket. Best-effort — failures are logged but do not abort deletion,
 * because the audit row + auth.delete must still proceed.
 */
async function purgeBucketPrefix(
  admin: SupabaseClient,
  bucket: string,
  prefix: string,
  depth = 0
): Promise<void> {
  if (depth > 6) return; // safety guard against pathological folder trees

  const { data: entries, error } = await admin.storage
    .from(bucket)
    .list(prefix, { limit: 1000 });

  if (error || !entries || entries.length === 0) return;

  const filePaths: string[] = [];
  const subFolders: string[] = [];

  for (const entry of entries) {
    // Storage list() returns folders as entries with `id === null` and
    // files as entries with a populated `id`. Use that to split.
    const isFolder = (entry as { id: string | null }).id === null;
    const fullPath = `${prefix}/${entry.name}`;
    if (isFolder) subFolders.push(fullPath);
    else filePaths.push(fullPath);
  }

  if (filePaths.length > 0) {
    const { error: removeErr } = await admin.storage
      .from(bucket)
      .remove(filePaths);
    if (removeErr) {
      console.warn(
        `[account/delete] storage.remove failed for ${bucket}/${prefix}:`,
        removeErr
      );
    }
  }

  for (const sub of subFolders) {
    await purgeBucketPrefix(admin, bucket, sub, depth + 1);
  }
}
