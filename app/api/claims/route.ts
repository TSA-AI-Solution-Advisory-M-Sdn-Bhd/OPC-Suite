import { NextRequest, NextResponse } from "next/server";
import { requireClaimScope } from "@/lib/auth/claimScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(req.url);
  const claim_type = searchParams.get("claim_type");

  // A token scoped to one half may only list that half. Without a claim_type
  // filter we require both, since the result would mix them.
  if (claim_type) {
    const guard = await requireClaimScope(req, claim_type, "read");
    if (guard) return guard;
  } else {
    for (const t of ["employee", "customer"]) {
      const guard = await requireClaimScope(req, t, "read");
      if (guard) return guard;
    }
  }
  const status = searchParams.get("status");
  const page = parseInt(searchParams.get("page") || "1");
  const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100);
  const offset = (page - 1) * limit;

  let query = supabase
    .from("claims")
    .select("*, projects(id, title), claim_lines(id, description, qty, unit_price, amount), claim_settlements(id, settlement_type, amount, settled_at)", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (claim_type) query = query.eq("claim_type", claim_type);
  if (status) query = query.eq("status", status);

  const employee_id = searchParams.get("employee_id");
  if (employee_id) query = query.eq("employee_id", employee_id);

  const project_id = searchParams.get("project_id");
  if (project_id) query = query.eq("project_id", project_id);

  const expense_category = searchParams.get("expense_category");
  if (expense_category) query = query.eq("expense_category", expense_category);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data, count, page, limit });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const {
    claim_type = "customer",
    reference_type,
    reference_id,
    contact_id,
    supplier_id,
    employee_id,
    claimant_name,
    claimant_email,
    title,
    description,
    claim_reason = "other",
    amount_claimed = 0,
    currency = "USD",
    lines = [],
    internal_notes,
    receipt_image_url,
    receipt_size_bytes,
    receipt_mime_type,
    merchant_name,
    expense_date,
    expense_category,
    project_id,
    reimbursement_method,
  } = body;

  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  // Returns and expense claims are separately scopable even though they share
  // this table — check the half that matches the type being created.
  const claimScopeGuard = await requireClaimScope(req, claim_type, "write");
  if (claimScopeGuard) return claimScopeGuard;

  // Whitelist `reimbursement_method` so the CHECK constraint never has
  // to do the rejection — keeps error messages friendlier and prevents
  // a typo on the wire from 500'ing the request. Defaults to the DB
  // default ('payroll') when the caller omits the field, which matches
  // the "monthly batch reimbursement" mental model documented in
  // migration 064.
  const safeReimbursementMethod =
    reimbursement_method === "direct" || reimbursement_method === "payroll"
      ? reimbursement_method
      : undefined;

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("default_currency, document_settings")
    .eq("id", user.id)
    .single();
  // Settings → Documents → "Auto-link Receipts". Default ON. When the
  // user explicitly disables it we skip both the folder lookup and
  // the documents row insert; the storage object is left in place
  // (it's already uploaded directly from the browser).
  const autoLinkReceipts =
    ((profile?.document_settings ?? null) as Record<string, unknown> | null)
      ?.auto_link_receipts !== false;

  const prefix = claim_type === "employee" ? "EXP" : "RET";
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.floor(Math.random() * 90000) + 10000;
  const claim_number = `${prefix}-${dateStr}-${rand}`;

  const { data: claim, error } = await supabase
    .from("claims")
    .insert({
      user_id: user.id,
      claim_number,
      claim_type,
      status: "draft",
      reference_type: reference_type || null,
      reference_id: reference_id || null,
      contact_id: contact_id || null,
      supplier_id: supplier_id || null,
      employee_id: employee_id || null,
      claimant_name: claimant_name || null,
      claimant_email: claimant_email || null,
      title,
      description: description || null,
      claim_reason,
      amount_claimed,
      currency: currency || profile?.default_currency || "USD",
      internal_notes: internal_notes || null,
      receipt_image_url: receipt_image_url || null,
      merchant_name: merchant_name || null,
      expense_date: expense_date || null,
      expense_category: expense_category || null,
      project_id: project_id || null,
      ...(safeReimbursementMethod
        ? { reimbursement_method: safeReimbursementMethod }
        : {}),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Document-side bookkeeping. Failures here MUST NOT roll back the claim
  // (claim row is already committed), but we surface them on the response as
  // `document_warning` so the UI can tell the user the receipt didn't link.
  //
  // Folder shape (per OPC product spec):
  //   /Expenses Receipt
  //     /Feb '26
  //       <Merchant> - <YYYY-MM-DD> - <Category>
  //
  // Only employee-claim receipts get filed under "Expenses Receipt".
  // Customer/supplier return claims (claim_type !== "employee") still
  // file under the legacy "Claims" folder so we don't pollute the
  // expenses tree with non-receipt artefacts.
  let documentWarning: string | null = null;

  // Captured here so the closure's TypeScript narrowing keeps `user`
  // non-null even after subsequent awaits.
  const userId = user.id;

  /**
   * Locate (or create) a folder for this user. Idempotent: matches on
   * (user_id, name, parent_id). Returns the folder id, or null + a
   * warning string when both lookup and create fail.
   */
  async function ensureFolder(
    name: string,
    parentId: string | null,
    color: string,
  ): Promise<{ id: string | null; warning: string | null }> {
    const lookup = supabase
      .from("document_folders")
      .select("id")
      .eq("user_id", userId)
      .eq("name", name);
    const filtered = parentId === null ? lookup.is("parent_id", null) : lookup.eq("parent_id", parentId);
    const { data: existing, error: lookupError } = await filtered.limit(1).maybeSingle();
    if (lookupError) {
      return { id: null, warning: `Could not locate "${name}" folder: ${lookupError.message}` };
    }
    if (existing?.id) return { id: existing.id as string, warning: null };

    const { data: created, error: insertError } = await supabase
      .from("document_folders")
      .insert({ user_id: userId, name, parent_id: parentId, color })
      .select("id")
      .single();
    if (insertError) {
      return { id: null, warning: `Could not create "${name}" folder: ${insertError.message}` };
    }
    return { id: (created?.id as string | undefined) ?? null, warning: null };
  }

  // Choose the destination folder + sub-folder + filename based on
  // claim type. Employee expense claims use the spec-mandated layout;
  // returns / customer claims fall back to the legacy single folder.
  const isEmployeeClaim = claim_type === "employee";
  let targetFolderId: string | null = null;

  if (isEmployeeClaim) {
    const root = await ensureFolder("Expenses Receipt", null, "#f59e0b");
    if (root.warning) {
      documentWarning = root.warning;
    } else if (root.id) {
      // Use expense_date when present (most accurate filing month);
      // fall back to today.
      const dateForMonth = expense_date ? new Date(expense_date) : new Date();
      const monthLabel = `${dateForMonth.toLocaleString("en-US", { month: "short" })} '${String(
        dateForMonth.getFullYear(),
      ).slice(-2)}`;
      const month = await ensureFolder(monthLabel, root.id, "#fbbf24");
      if (month.warning) {
        documentWarning = month.warning;
      } else {
        targetFolderId = month.id;
      }
    }
  } else {
    const fallback = await ensureFolder("Claims", null, "#f59e0b");
    if (fallback.warning) documentWarning = fallback.warning;
    else targetFolderId = fallback.id;
  }

  if (receipt_image_url && autoLinkReceipts) {
    // Strip query string (signed-URL token) before extracting the storage path.
    const urlWithoutQuery = receipt_image_url.split("?")[0];
    const storagePath = urlWithoutQuery.includes("/user-documents/")
      ? urlWithoutQuery.split("/user-documents/").pop() ?? null
      : null;

    // Cap to the allowed doc_category CHECK list (see migration 016).
    const safeMime: string =
      typeof receipt_mime_type === "string" && receipt_mime_type.startsWith("image/")
        ? receipt_mime_type
        : "image/jpeg";
    const safeSize: number =
      typeof receipt_size_bytes === "number" && receipt_size_bytes >= 0 ? receipt_size_bytes : 0;

    // Filename: "<Merchant> - <YYYY-MM-DD> - <Category>" for employee
    // receipts. Falls back to the claim title when merchant info is
    // missing (rare; OCR usually fills it). Non-employee claims keep
    // the legacy "Claim Receipt - <title>" name.
    const documentName = isEmployeeClaim
      ? [
          merchant_name?.trim() || title,
          expense_date || new Date().toISOString().slice(0, 10),
          expense_category || "other",
        ]
          .filter(Boolean)
          .join(" - ")
      : `Claim Receipt - ${title}`;

    const { error: docInsertError } = await supabase.from("documents").insert({
      user_id: user.id,
      name: documentName,
      description: merchant_name ? `Receipt from ${merchant_name}` : null,
      file_type: safeMime,
      doc_category: "receipt",
      storage_path: storagePath || receipt_image_url,
      size_bytes: safeSize,
      embedded: false,
      folder_id: targetFolderId,
      claim_id: claim.id,
      tags: isEmployeeClaim ? ["expense", "receipt"] : ["claim", "receipt"],
    });

    if (docInsertError) {
      console.error("[claims/POST] Failed to insert receipt document:", docInsertError.message);
      documentWarning = `Receipt was uploaded but not linked: ${docInsertError.message}`;
    } else if (safeSize > 0) {
      // Keep storage_quota_used in sync — the receipt bytes were uploaded
      // directly from the browser, which bypasses /api/documents/upload's
      // quota counter. Failure here is non-fatal (admin RPC may be revoked).
      const { error: rpcError } = await supabase.rpc("increment_storage_used", {
        p_user_id: user.id,
        p_bytes: safeSize,
      });
      if (rpcError) {
        console.warn("[claims/POST] increment_storage_used failed:", rpcError.message);
      }
    }
  }

  // Insert claim lines
  if (lines.length > 0) {
    const claimLines = lines.map((l: { product_id?: string; item_id?: string; description: string; qty: number; unit_price: number; notes?: string }) => ({
      claim_id: claim.id,
      user_id: user.id,
      product_id: l.product_id || null,
      item_id: l.item_id || null,
      description: l.description,
      qty: l.qty || 1,
      unit_price: l.unit_price || 0,
      notes: l.notes || null,
    }));
    await supabase.from("claim_lines").insert(claimLines);
  }

  // Log creation event
  await supabase.from("claim_events").insert({
    claim_id: claim.id,
    user_id: user.id,
    event_type: "created",
    to_status: "draft",
    notes: "Claim created",
  });

  return NextResponse.json(
    documentWarning ? { ...claim, document_warning: documentWarning } : claim,
    { status: 201 }
  );
}
