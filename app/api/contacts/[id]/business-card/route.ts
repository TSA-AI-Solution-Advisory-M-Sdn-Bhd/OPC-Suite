import { NextRequest, NextResponse } from "next/server";
import { getBase64SizeBytes, MAX_BASE64_IMAGE_BYTES } from "@/lib/utils/base64";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 * POST /api/contacts/{id}/business-card
 *
 * Stores the raw business-card image in Supabase Storage and creates
 * a `documents` row inside the user's "Name Card" folder. Used after
 * /api/contacts/scan-card extracts text — the form first creates the
 * contact, then we attach the image here so the storage_path / docs
 * row can reference the contact_id.
 *
 * Filename rules (per OPC product spec):
 *   - Folder:        "Name Card" (root)
 *   - Document name: {Contact Name}
 *   - Storage path:  {userId}/name-cards/{slug}_{ts}.{ext}
 *
 * Idempotent: if a "Name Card" folder already exists at the root level
 * we reuse it. Failures here MUST NOT roll back the contact (it's
 * already saved); we surface the warning to the client instead.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: contactId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { imageBase64, mimeType } = (await request.json()) as {
    imageBase64?: string;
    mimeType?: string;
  };
  if (!imageBase64) {
    return NextResponse.json({ error: "imageBase64 is required" }, { status: 400 });
  }

  const rawSize = getBase64SizeBytes(imageBase64);
  if (rawSize > MAX_BASE64_IMAGE_BYTES) {
    const mb = (rawSize / 1024 / 1024).toFixed(1);
    const maxMb = (MAX_BASE64_IMAGE_BYTES / 1024 / 1024).toFixed(0);
    return NextResponse.json(
      { error: `Image is ${mb} MB — please use a photo under ${maxMb} MB.` },
      { status: 413 },
    );
  }

  const { data: contact, error: contactError } = await supabase
    .from("contacts")
    .select("id, name")
    .eq("id", contactId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (contactError || !contact) {
    return NextResponse.json({ error: "Contact not found" }, { status: 404 });
  }

  const safeMime =
    typeof mimeType === "string" && mimeType.startsWith("image/") ? mimeType : "image/jpeg";
  const ext = safeMime.split("/")[1]?.split("+")[0] || "jpg";

  // Upload bytes
  const buffer = Buffer.from(imageBase64, "base64");
  const slug =
    (contact.name as string)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 60) || "name-card";
  const storagePath = `${user.id}/name-cards/${slug}_${Date.now()}.${ext}`;

  const { error: storageError } = await supabase.storage
    .from("user-documents")
    .upload(storagePath, buffer, { contentType: safeMime, upsert: false });
  if (storageError) {
    return NextResponse.json({ error: storageError.message }, { status: 500 });
  }

  // Idempotent root-level "Name Card" folder
  let nameCardFolderId: string | null = null;
  const { data: existingFolder } = await supabase
    .from("document_folders")
    .select("id")
    .eq("user_id", user.id)
    .eq("name", "Name Card")
    .is("parent_id", null)
    .limit(1)
    .maybeSingle();

  if (existingFolder?.id) {
    nameCardFolderId = existingFolder.id;
  } else {
    const { data: newFolder, error: folderInsertError } = await supabase
      .from("document_folders")
      .insert({ user_id: user.id, name: "Name Card", color: "#0ea5e9" })
      .select("id")
      .single();
    if (folderInsertError) {
      // Non-fatal: clean up the orphan storage object then bail.
      await supabase.storage.from("user-documents").remove([storagePath]);
      return NextResponse.json({ error: folderInsertError.message }, { status: 500 });
    }
    nameCardFolderId = newFolder?.id ?? null;
  }

  const { data: doc, error: docError } = await supabase
    .from("documents")
    .insert({
      user_id: user.id,
      name: contact.name,
      file_type: safeMime,
      storage_path: storagePath,
      size_bytes: rawSize,
      embedded: false,
      doc_category: "other",
      folder_id: nameCardFolderId,
      contact_id: contact.id,
      tags: ["contact", "business-card"],
    })
    .select("id, name, storage_path")
    .single();

  if (docError) {
    await supabase.storage.from("user-documents").remove([storagePath]);
    return NextResponse.json({ error: docError.message }, { status: 500 });
  }

  // Best-effort quota counter (admin RPC may be revoked for service tier).
  await supabase
    .rpc("increment_storage_used", { p_user_id: user.id, p_bytes: rawSize })
    .then(() => undefined, () => undefined);

  return NextResponse.json(doc, { status: 201 });
}
