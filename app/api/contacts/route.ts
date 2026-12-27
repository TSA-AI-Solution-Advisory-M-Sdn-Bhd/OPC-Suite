import { NextRequest, NextResponse } from "next/server";
import { chunkAndEmbed } from "@/lib/openai/rag";
import { getUserOpenAIKey } from "@/lib/openai/client";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "contacts.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const status = searchParams.get("status");

  let query = supabase
    .from("contacts")
    .select("*, contact_social_handles(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (q) {
    const sq = q.replace(/[%_,().]/g, "");
    query = query.or(`name.ilike.%${sq}%,email.ilike.%${sq}%,company.ilike.%${sq}%`);
  }
  // Was accepted on the wire but never applied.
  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "contacts.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { social_handles, ...raw } = body;

  const ALLOWED_FIELDS = [
    "name", "email", "phone", "company", "title", "address",
    "city", "state", "country", "postal_code", "website", "notes",
    "source", "tags", "date_of_birth", "industry", "whatsapp", "status", "avatar_url",
    // International contact fields (added in migration 053)
    "country_code", "address_line_1", "address_line_2", "state_region",
    "tax_id", "tax_id_country",
    "preferred_language", "preferred_currency", "timezone", "is_business",
    "office_phone",
  ];
  const contactData: Record<string, unknown> = {};
  for (const key of ALLOWED_FIELDS) {
    if (key in raw) contactData[key] = raw[key];
  }

  // Cast through `never` so the JSON-blob-shaped `contactData` is accepted by
  // Supabase's strongly-typed insert overloads. The runtime data is whitelisted
  // via ALLOWED_FIELDS above.
  const { data: contact, error } = await supabase
    .from("contacts")
    .insert({ ...contactData, user_id: user.id } as never)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Insert social handles
  if (social_handles && social_handles.length > 0) {
    await supabase.from("contact_social_handles").insert(
      social_handles.map((h: { platform: string; handle: string }) => ({
        contact_id: contact.id,
        platform: h.platform,
        handle: h.handle,
      }))
    );
  }

  // Ingest contact info into RAG
  const ragContent = [
    `Contact: ${contact.name}`,
    contact.company ? `Company: ${contact.company}` : "",
    contact.email ? `Email: ${contact.email}` : "",
    contact.phone ? `Phone: ${contact.phone}` : "",
    contact.title ? `Title: ${contact.title}` : "",
    contact.notes ? `Notes: ${contact.notes}` : "",
  ].filter(Boolean).join("\n");

  getUserOpenAIKey(user.id).then(key =>
    chunkAndEmbed(key, user.id, contact.id, ragContent, { source: "contact_profile" }, contact.id)
  ).catch(console.error);

  return NextResponse.json(contact, { status: 201 });
}
