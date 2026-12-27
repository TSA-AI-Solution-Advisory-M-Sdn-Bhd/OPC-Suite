import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB per photo

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const { data, error } = await supabase
    .from("claim_attachments")
    .select("*")
    .eq("claim_id", id)
    .eq("user_id", user.id)
    .order("created_at");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const withUrls = await Promise.all(
    (data || []).map(async (att) => {
      if (att.file_url?.startsWith("http")) return att;
      const { data: signed } = await supabase.storage
        .from("user-documents")
        .createSignedUrl(att.file_url, 3600);
      return { ...att, signed_url: signed?.signedUrl || null };
    })
  );

  return NextResponse.json(withUrls);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "File is required" }, { status: 400 });
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File must be under 10 MB" }, { status: 400 });
    }

    const ext = file.name.split(".").pop() || "jpg";
    const storagePath = `${user.id}/returns/${id}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;

    const { error: storageError } = await supabase.storage
      .from("user-documents")
      .upload(storagePath, file, { contentType: file.type });
    if (storageError) {
      return NextResponse.json({ error: storageError.message }, { status: 500 });
    }

    const { data: att, error: dbError } = await supabase
      .from("claim_attachments")
      .insert({
        claim_id: id,
        user_id: user.id,
        file_name: file.name,
        file_url: storagePath,
        file_type: file.type,
        size_bytes: file.size,
      })
      .select()
      .single();

    if (dbError) {
      await supabase.storage.from("user-documents").remove([storagePath]);
      return NextResponse.json({ error: dbError.message }, { status: 500 });
    }

    await supabase.from("documents").insert({
      user_id: user.id,
      name: file.name,
      file_type: file.type,
      storage_path: storagePath,
      size_bytes: file.size,
      doc_category: "receipt",
      claim_id: id,
      description: `Return photo evidence`,
      tags: ["return", "photo-evidence"],
    }).select().single();

    const { data: signed } = await supabase.storage
      .from("user-documents")
      .createSignedUrl(storagePath, 3600);

    return NextResponse.json(
      { ...att, signed_url: signed?.signedUrl || null },
      { status: 201 }
    );
  }

  const body = await req.json();
  const { file_name, file_url, file_type, size_bytes } = body;
  if (!file_name || !file_url) {
    return NextResponse.json({ error: "file_name and file_url required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("claim_attachments")
    .insert({
      claim_id: id,
      user_id: user.id,
      file_name,
      file_url,
      file_type: file_type || null,
      size_bytes: size_bytes || 0,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
