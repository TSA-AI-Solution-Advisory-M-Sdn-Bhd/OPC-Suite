"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Upload, Download, Search, Mail, Phone, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CsvToolbar } from "@/components/ui/CsvToolbar";

const PLATFORM_COLORS: Record<string, string> = {
  whatsapp: "bg-green-100 text-green-700",
  wechat: "bg-green-200 text-green-800",
  messenger: "bg-blue-200 text-blue-800",
  facebook: "bg-blue-300 text-blue-900",
};

interface Contact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  title: string | null;
  avatar_url: string | null;
  contact_social_handles: Array<{ id: string; platform: string; handle: string }>;
}

export function ContactListClient({ initialContacts }: { initialContacts: Contact[] }) {
  const [contacts, setContacts] = useState(initialContacts);
  const [search, setSearch] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const filtered = contacts.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.company?.toLowerCase().includes(search.toLowerCase()) ||
      c.email?.toLowerCase().includes(search.toLowerCase())
  );

  function handleExport() {
    const rows = contacts.map((c) => ({
      Name: c.name,
      Email: c.email ?? "",
      Phone: c.phone ?? "",
      "Office Phone": (c as any).office_phone ?? "",
      Company: c.company ?? "",
      Title: c.title ?? "",
      ...Object.fromEntries(
        c.contact_social_handles.map((h) => [h.platform, h.handle])
      ),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Contacts");
    XLSX.writeFile(wb, "my-opc-system-contacts.xlsx");
    toast.success("Contacts exported");
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "buffer" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, string>>(ws);

    let imported = 0;
    for (const row of rows) {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: row.Name || row.name || "Unknown",
          email: row.Email || row.email || null,
          phone: row.Phone || row.phone || null,
          office_phone: row["Office Phone"] || row.office_phone || null,
          company: row.Company || row.company || null,
          title: row.Title || row.title || null,
        }),
      });
      if (res.ok) {
        const contact = await res.json();
        // The create API returns the bare row; the list also renders social handles.
        setContacts((prev) => [{ ...contact, contact_social_handles: contact.contact_social_handles ?? [] }, ...prev]);
        imported++;
      }
    }
    toast.success(`Imported ${imported} contacts`);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleDelete(e: React.MouseEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Delete this contact? This cannot be undone.")) return;
    const res = await fetch(`/api/contacts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setContacts((prev) => prev.filter((c) => c.id !== id));
      toast.success("Contact deleted");
    } else {
      toast.error("Failed to delete contact");
    }
  }

  return (
    <div className="space-y-4">
      <div className="crm-shell flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search contacts..."
            className="h-10 rounded-xl border-slate-200/80 bg-white/85 pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImport} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="rounded-xl bg-white/80 flex-1 sm:flex-initial" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4 mr-2" />
            Import Excel
          </Button>
          <Button variant="outline" size="sm" className="rounded-xl bg-white/80 flex-1 sm:flex-initial" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export Excel
          </Button>
          <CsvToolbar
            exportFilename="contacts.csv"
            onExport={async () => contacts.map((c) => ({
              name: c.name,
              email: c.email ?? "",
              phone: c.phone ?? "",
              office_phone: (c as any).office_phone ?? "",
              company: c.company ?? "",
              title: c.title ?? "",
              social_handles: c.contact_social_handles.map((h) => `${h.platform}:${h.handle}`).join("; "),
            }))}
            importUrl="/api/contacts/import"
            onImportSuccess={() => window.location.reload()}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((contact) => (
          <Card key={contact.id} className="crm-card h-full rounded-2xl border-slate-200/80 transition-all hover:-translate-y-0.5 hover:border-indigo-300 relative group">
            <Link href={`/dashboard/contacts/${contact.id}`} className="block">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-gradient-to-br from-indigo-100 to-sky-100 text-indigo-700 font-semibold text-sm">
                      {contact.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{contact.name}</p>
                    {contact.title && contact.company && (
                      <p className="text-xs text-slate-500 truncate">{contact.title} · {contact.company}</p>
                    )}
                    {contact.email && (
                      <p className="text-xs text-slate-400 flex items-center gap-1 mt-1 truncate">
                        <Mail className="h-3 w-3" />
                        {contact.email}
                      </p>
                    )}
                    {contact.phone && (
                      <p className="text-xs text-slate-400 flex items-center gap-1 truncate">
                        <Phone className="h-3 w-3" />
                        {contact.phone}
                      </p>
                    )}
                    {contact.contact_social_handles.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {contact.contact_social_handles.slice(0, 3).map((h) => (
                          <Badge
                            key={h.id}
                            variant="secondary"
                            className={`text-xs ${PLATFORM_COLORS[h.platform] ?? "bg-slate-100 text-slate-600"}`}
                          >
                            {h.platform}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Link>
            <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  router.push(`/dashboard/contacts/${contact.id}`);
                }}
              >
                <Pencil className="h-3.5 w-3.5 text-slate-500" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 hover:text-red-600"
                onClick={(e) => handleDelete(e, contact.id)}
              >
                <Trash2 className="h-3.5 w-3.5 text-slate-500" />
              </Button>
            </div>
          </Card>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-full text-center py-12 text-slate-400">
            <p>No contacts found</p>
          </div>
        )}
      </div>
    </div>
  );
}
