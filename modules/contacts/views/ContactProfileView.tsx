"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SocialHandles } from "@/modules/contacts/components/SocialHandles";
import { format } from "date-fns";
import {
  ArrowLeft, Mail, Phone, Building2, Globe, MapPin,
  Calendar, FileText, DollarSign, ShoppingCart, ClipboardList,
  Plus, Pencil, Trash2, Check, X, StickyNote, Activity, Sparkles,
  Wrench, Receipt, PhoneCall, Video, MailOpen, Shield,
  ShieldCheck, ShieldAlert, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { COUNTRIES } from "@/lib/constants/countries";

interface Note {
  id: string;
  content: string;
  source: "user" | "ai";
  note_type: string;
  created_at: string;
  updated_at: string;
}

interface ActivityItem {
  id: string;
  type: string;
  title: string;
  description: string | null;
  scheduled_at: string | null;
  completed_at: string | null;
  created_at: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

interface ContactProfileProps {
  contact: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    office_phone?: string | null;
    company: string | null;
    title: string | null;
    avatar_url: string | null;
    address: string | null;
    website: string | null;
    notes: string | null;
    // Structured international fields (migration 053). All nullable for
    // backwards compatibility with rows created before the migration.
    country_code?: string | null;
    address_line_1?: string | null;
    address_line_2?: string | null;
    city?: string | null;
    state_region?: string | null;
    postal_code?: string | null;
    tax_id?: string | null;
    tax_id_country?: string | null;
    tax_id_valid?: boolean | null;
    tax_id_validated_at?: string | null;
    is_business?: boolean | null;
    contact_social_handles: Array<{ id: string; platform: string; handle: string }>;
    contact_documents: Array<{ id: string; file_url: string; file_name: string; file_type: string }>;
  };
  activities: ActivityItem[];
  deals: Array<{ id: string; title: string; value: number | null; currency: string; status: string; pipeline_stages: { name: string } | null }>;
  communications: Array<{ id: string; channel: string; direction: string; content: string; created_at: string }>;
  initialNotes?: Note[];
  projects?: any[];
  serviceJobs?: any[];
  salesOrders?: any[];
  quotations?: any[];
  meetings?: any[];
  calls?: any[];
  payments?: any[];
  claims?: any[];
  orders?: any[];
}

export function ContactProfile({
  contact: initialContact, activities: initialActivities, deals, communications, initialNotes = [],
  projects = [], serviceJobs = [], salesOrders = [], quotations = [],
  meetings = [], calls = [], payments = [], claims = [], orders = [],
}: ContactProfileProps) {
  const [contact, setContact] = useState(initialContact);
  const [activeTab, setActiveTab] = useState("info");
  const [editMode, setEditMode] = useState(false);
  const router = useRouter();
  const [editFields, setEditFields] = useState({
    name: contact.name,
    email: contact.email ?? "",
    phone: contact.phone ?? "",
    office_phone: contact.office_phone ?? "",
    company: contact.company ?? "",
    title: contact.title ?? "",
    address: contact.address ?? "",
    website: contact.website ?? "",
    // Structured address (added in migration 053)
    address_line_1: contact.address_line_1 ?? "",
    address_line_2: contact.address_line_2 ?? "",
    city: contact.city ?? "",
    state_region: contact.state_region ?? "",
    postal_code: contact.postal_code ?? "",
    country_code: contact.country_code ?? "",
    // Tax compliance
    tax_id: contact.tax_id ?? "",
    tax_id_country: contact.tax_id_country ?? "",
    is_business: contact.is_business ?? false,
  });
  const [savingContact, setSavingContact] = useState(false);
  const [taxIdState, setTaxIdState] = useState<"idle" | "checking" | "valid" | "invalid">(
    contact.tax_id_valid === true ? "valid" : contact.tax_id_valid === false ? "invalid" : "idle"
  );
  const [taxIdMessage, setTaxIdMessage] = useState<string | null>(
    contact.tax_id_validated_at
      ? `Last verified ${new Date(contact.tax_id_validated_at).toLocaleDateString()}`
      : null
  );

  async function verifyTaxId() {
    const country = editFields.tax_id_country || editFields.country_code;
    if (!country || !editFields.tax_id) {
      toast.error("Enter both country and tax ID first");
      return;
    }
    setTaxIdState("checking");
    setTaxIdMessage(null);
    try {
      const res = await fetch("/api/tax-id/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country,
          tax_id: editFields.tax_id,
          scope: "contact",
          scope_id: contact.id,
        }),
      });
      const json = (await res.json()) as { is_valid?: boolean; name?: string; error?: string };
      if (!res.ok || !json.is_valid) {
        setTaxIdState("invalid");
        setTaxIdMessage(json.error || "Tax ID is not currently valid");
        return;
      }
      setTaxIdState("valid");
      setTaxIdMessage(json.name ? `Registered to: ${json.name}` : "Valid tax ID");
      toast.success("Tax ID verified");
      // Refresh contact state so the new validated_at timestamp shows
      setContact((prev) => ({
        ...prev,
        tax_id_valid: true,
        tax_id_validated_at: new Date().toISOString(),
      }));
    } catch (e) {
      setTaxIdState("invalid");
      setTaxIdMessage(e instanceof Error ? e.message : "Network error");
    }
  }

  async function handleSaveContact() {
    setSavingContact(true);
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editFields),
      });
      if (res.ok) {
        const updated = await res.json();
        setContact((prev) => ({ ...prev, ...updated }));
        setEditMode(false);
      }
    } finally {
      setSavingContact(false);
    }
  }

  async function handleDeleteContact() {
    if (!window.confirm("Delete this contact? This action cannot be undone.")) return;
    const res = await fetch(`/api/contacts/${contact.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/dashboard/contacts");
    }
  }

  // Notes state
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [noteFilter, setNoteFilter] = useState<"all" | "user" | "ai">("all");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [newNoteType, setNewNoteType] = useState("general");
  const [savingNote, setSavingNote] = useState(false);
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [editNoteContent, setEditNoteContent] = useState("");

  // Activities state
  const [activities, setActivities] = useState<ActivityItem[]>(initialActivities);
  const [showAddActivity, setShowAddActivity] = useState(false);
  const [newActivity, setNewActivity] = useState({ type: "note", title: "", description: "" });
  const [savingActivity, setSavingActivity] = useState(false);

  const filteredNotes = notes.filter(n => noteFilter === "all" ? true : n.source === noteFilter);

  async function handleAddNote() {
    if (!newNoteContent.trim()) return;
    setSavingNote(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: newNoteContent,
          contact_id: contact.id,
          source: "user",
          note_type: newNoteType,
        }),
      });
      const note = await res.json();
      if (res.ok) {
        setNotes([note, ...notes]);
        setNewNoteContent("");
        setNewNoteType("general");
      }
    } finally {
      setSavingNote(false);
    }
  }

  async function handleUpdateNote(id: string) {
    if (!editNoteContent.trim()) return;
    const res = await fetch(`/api/notes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: editNoteContent }),
    });
    if (res.ok) {
      const updated = await res.json();
      setNotes(notes.map(n => n.id === id ? updated : n));
      setEditingNote(null);
    }
  }

  async function handleDeleteNote(id: string) {
    const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
    if (res.ok) setNotes(notes.filter(n => n.id !== id));
  }

  async function handleAddActivity() {
    if (!newActivity.title.trim()) return;
    setSavingActivity(true);
    try {
      const res = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newActivity, contact_id: contact.id }),
      });
      if (res.ok) {
        const act = await res.json();
        setActivities([act, ...activities]);
        setNewActivity({ type: "note", title: "", description: "" });
        setShowAddActivity(false);
      }
    } finally {
      setSavingActivity(false);
    }
  }

  async function handleCompleteActivity(id: string) {
    const res = await fetch(`/api/activities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed_at: new Date().toISOString() }),
    });
    if (res.ok) {
      const updated = await res.json();
      setActivities(activities.map(a => a.id === id ? updated : a));
    }
  }

  return (
    <div className="space-y-6">
      {/* Back + Header */}
      <div className="flex items-start gap-4">
        <Button asChild variant="ghost" size="sm" className="mt-1">
          <Link href="/dashboard/contacts">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Contacts
          </Link>
        </Button>
        <div className="flex items-center gap-4 flex-1">
          <Avatar className="h-14 w-14">
            <AvatarFallback className="bg-indigo-100 text-indigo-700 font-bold text-lg">
              {contact.name.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{contact.name}</h1>
            {contact.title && contact.company && (
              <p className="text-slate-500 text-sm">{contact.title} at {contact.company}</p>
            )}
          </div>
          <div className="ml-auto flex gap-2">
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl gap-1.5"
              onClick={() => {
                setEditFields({
                  name: contact.name,
                  email: contact.email ?? "",
                  phone: contact.phone ?? "",
                  office_phone: contact.office_phone ?? "",
                  company: contact.company ?? "",
                  title: contact.title ?? "",
                  address: contact.address ?? "",
                  website: contact.website ?? "",
                  address_line_1: contact.address_line_1 ?? "",
                  address_line_2: contact.address_line_2 ?? "",
                  city: contact.city ?? "",
                  state_region: contact.state_region ?? "",
                  postal_code: contact.postal_code ?? "",
                  country_code: contact.country_code ?? "",
                  tax_id: contact.tax_id ?? "",
                  tax_id_country: contact.tax_id_country ?? "",
                  is_business: contact.is_business ?? false,
                });
                setEditMode(true);
                setActiveTab("info");
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl gap-1.5 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300"
              onClick={handleDeleteContact}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        </div>
      </div>

      {/* Social Handles */}
      {contact.contact_social_handles.length > 0 && (
        <SocialHandles handles={contact.contact_social_handles} contactPhone={contact.phone} />
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-slate-100 flex-wrap h-auto gap-1 p-1">
          <TabsTrigger value="info">Info</TabsTrigger>
          <TabsTrigger value="notes" className="flex items-center gap-1">
            <StickyNote className="h-3.5 w-3.5" /> Notes ({notes.length})
          </TabsTrigger>
          <TabsTrigger value="activities" className="flex items-center gap-1">
            <Activity className="h-3.5 w-3.5" /> Activities ({activities.length})
          </TabsTrigger>
          {deals.length > 0 && <TabsTrigger value="deals">Deals ({deals.length})</TabsTrigger>}
          {serviceJobs.length > 0 && (
            <TabsTrigger value="service-jobs" className="flex items-center gap-1">
              <Wrench className="h-3.5 w-3.5" /> Service Jobs ({serviceJobs.length})
            </TabsTrigger>
          )}
          {salesOrders.length > 0 && (
            <TabsTrigger value="sales-orders" className="flex items-center gap-1">
              <ShoppingCart className="h-3.5 w-3.5" /> Sales Orders ({salesOrders.length})
            </TabsTrigger>
          )}
          {quotations.length > 0 && (
            <TabsTrigger value="quotations" className="flex items-center gap-1">
              <ClipboardList className="h-3.5 w-3.5" /> Quotations ({quotations.length})
            </TabsTrigger>
          )}
          {orders.length > 0 && <TabsTrigger value="orders">Orders ({orders.length})</TabsTrigger>}
          {projects.length > 0 && <TabsTrigger value="projects">Projects ({projects.length})</TabsTrigger>}
          {meetings.length > 0 && (
            <TabsTrigger value="meetings" className="flex items-center gap-1">
              <Video className="h-3.5 w-3.5" /> Meetings ({meetings.length})
            </TabsTrigger>
          )}
          {(calls.length > 0 || communications.length > 0) && (
            <TabsTrigger value="communications" className="flex items-center gap-1">
              <MailOpen className="h-3.5 w-3.5" /> Comms ({communications.length + calls.length})
            </TabsTrigger>
          )}
          {payments.length > 0 && (
            <TabsTrigger value="payments" className="flex items-center gap-1">
              <DollarSign className="h-3.5 w-3.5" /> Payments ({payments.length})
            </TabsTrigger>
          )}
          {claims.length > 0 && (
            <TabsTrigger value="claims" className="flex items-center gap-1">
              <Shield className="h-3.5 w-3.5" /> Claims ({claims.length})
            </TabsTrigger>
          )}
          <TabsTrigger value="documents">Documents ({contact.contact_documents.length})</TabsTrigger>
        </TabsList>

        {/* INFO TAB */}
        <TabsContent value="info">
          <Card className="border-slate-200">
            <CardContent className="p-6 space-y-4">
              {editMode ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Name *</label>
                      <Input value={editFields.name} onChange={(e) => setEditFields((p) => ({ ...p, name: e.target.value }))} className="h-9 rounded-lg" required />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Email</label>
                      <Input type="email" value={editFields.email} onChange={(e) => setEditFields((p) => ({ ...p, email: e.target.value }))} className="h-9 rounded-lg" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Mobile Phone</label>
                      <Input value={editFields.phone} onChange={(e) => setEditFields((p) => ({ ...p, phone: e.target.value }))} className="h-9 rounded-lg" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Office Phone</label>
                      <Input value={editFields.office_phone} onChange={(e) => setEditFields((p) => ({ ...p, office_phone: e.target.value }))} className="h-9 rounded-lg" placeholder="+60 3-1234 5678" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Company</label>
                      <Input value={editFields.company} onChange={(e) => setEditFields((p) => ({ ...p, company: e.target.value }))} className="h-9 rounded-lg" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Title</label>
                      <Input value={editFields.title} onChange={(e) => setEditFields((p) => ({ ...p, title: e.target.value }))} className="h-9 rounded-lg" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Website</label>
                      <Input value={editFields.website} onChange={(e) => setEditFields((p) => ({ ...p, website: e.target.value }))} className="h-9 rounded-lg" />
                    </div>
                  </div>

                  {/* Structured address (migration 053) — replaces single-line address */}
                  <Separator />
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Address</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="md:col-span-2">
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Address line 1</label>
                        <Input value={editFields.address_line_1} onChange={(e) => setEditFields((p) => ({ ...p, address_line_1: e.target.value }))} className="h-9 rounded-lg" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Address line 2 <span className="text-slate-400">(optional)</span></label>
                        <Input value={editFields.address_line_2} onChange={(e) => setEditFields((p) => ({ ...p, address_line_2: e.target.value }))} className="h-9 rounded-lg" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">City</label>
                        <Input value={editFields.city} onChange={(e) => setEditFields((p) => ({ ...p, city: e.target.value }))} className="h-9 rounded-lg" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">State / Province</label>
                        <Input value={editFields.state_region} onChange={(e) => setEditFields((p) => ({ ...p, state_region: e.target.value }))} className="h-9 rounded-lg" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Postal code</label>
                        <Input value={editFields.postal_code} onChange={(e) => setEditFields((p) => ({ ...p, postal_code: e.target.value }))} className="h-9 rounded-lg" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Country</label>
                        <select
                          value={editFields.country_code}
                          onChange={(e) => setEditFields((p) => ({ ...p, country_code: e.target.value }))}
                          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                        >
                          <option value="">— Select —</option>
                          {COUNTRIES.map((c) => (
                            <option key={c.code} value={c.code}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Tax ID + verification */}
                  <Separator />
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-semibold text-slate-700">Tax ID</p>
                      <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editFields.is_business}
                          onChange={(e) => setEditFields((p) => ({ ...p, is_business: e.target.checked }))}
                          className="h-3.5 w-3.5 rounded border-slate-300"
                        />
                        Business contact (B2B)
                      </label>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-[1fr,2fr,auto] gap-2">
                      <select
                        value={editFields.tax_id_country}
                        onChange={(e) => setEditFields((p) => ({ ...p, tax_id_country: e.target.value }))}
                        className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                      >
                        <option value="">Country</option>
                        {COUNTRIES.map((c) => (
                          <option key={c.code} value={c.code}>{c.code}</option>
                        ))}
                      </select>
                      <Input
                        value={editFields.tax_id}
                        onChange={(e) => setEditFields((p) => ({ ...p, tax_id: e.target.value }))}
                        placeholder="e.g. DE123456789"
                        className="h-9 rounded-lg"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={verifyTaxId}
                        disabled={taxIdState === "checking" || !editFields.tax_id || !(editFields.tax_id_country || editFields.country_code)}
                      >
                        {taxIdState === "checking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Verify"}
                      </Button>
                    </div>
                    {taxIdState !== "idle" && (
                      <div className={`mt-2 flex items-start gap-1.5 text-xs ${
                        taxIdState === "valid" ? "text-emerald-700" :
                        taxIdState === "invalid" ? "text-rose-700" : "text-slate-500"
                      }`}>
                        {taxIdState === "valid"   && <ShieldCheck className="h-3.5 w-3.5 mt-0.5" />}
                        {taxIdState === "invalid" && <ShieldAlert className="h-3.5 w-3.5 mt-0.5" />}
                        <span>{taxIdMessage}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setEditMode(false)}>
                      <X className="h-3 w-3 mr-1" /> Cancel
                    </Button>
                    <Button size="sm" className="rounded-lg bg-indigo-600 hover:bg-indigo-700" onClick={handleSaveContact} disabled={savingContact || !editFields.name.trim()}>
                      <Check className="h-3 w-3 mr-1" /> {savingContact ? "Saving…" : "Save"}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {contact.email && (
                      <a href={`mailto:${contact.email}`} className="flex items-center gap-2 text-sm text-slate-700 hover:text-indigo-600">
                        <Mail className="h-4 w-4 text-slate-400" />
                        {contact.email}
                      </a>
                    )}
                    {contact.phone && (
                      <a href={`tel:${contact.phone}`} className="flex items-center gap-2 text-sm text-slate-700 hover:text-indigo-600">
                        <Phone className="h-4 w-4 text-slate-400" />
                        <span><span className="text-slate-400 text-xs mr-1">Mobile</span>{contact.phone}</span>
                      </a>
                    )}
                    {contact.office_phone && (
                      <a href={`tel:${contact.office_phone}`} className="flex items-center gap-2 text-sm text-slate-700 hover:text-indigo-600">
                        <Phone className="h-4 w-4 text-slate-400" />
                        <span><span className="text-slate-400 text-xs mr-1">Office</span>{contact.office_phone}</span>
                      </a>
                    )}
                    {contact.company && (
                      <span className="flex items-center gap-2 text-sm text-slate-700">
                        <Building2 className="h-4 w-4 text-slate-400" />
                        {contact.company}
                      </span>
                    )}
                    {contact.title && (
                      <span className="flex items-center gap-2 text-sm text-slate-700">
                        <FileText className="h-4 w-4 text-slate-400" />
                        {contact.title}
                      </span>
                    )}
                    {contact.website && (
                      <a href={contact.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-slate-700 hover:text-indigo-600">
                        <Globe className="h-4 w-4 text-slate-400" />
                        {contact.website}
                      </a>
                    )}
                    {(contact.address || contact.address_line_1) && (
                      <span className="flex items-start gap-2 text-sm text-slate-700">
                        <MapPin className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                        <span>
                          {/* Prefer the structured address, fall back to legacy single-line. */}
                          {contact.address_line_1
                            ? [
                                contact.address_line_1,
                                contact.address_line_2,
                                [contact.city, contact.state_region, contact.postal_code].filter(Boolean).join(" "),
                                COUNTRIES.find((c) => c.code === contact.country_code)?.name,
                              ].filter(Boolean).join(", ")
                            : contact.address}
                        </span>
                      </span>
                    )}
                    {contact.tax_id && (
                      <span className="flex items-center gap-2 text-sm text-slate-700">
                        <Receipt className="h-4 w-4 text-slate-400" />
                        <span className="font-mono">{contact.tax_id_country || ""} {contact.tax_id}</span>
                        {contact.tax_id_valid === true && (
                          <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        )}
                        {contact.tax_id_valid === false && (
                          <ShieldAlert className="h-4 w-4 text-rose-600" />
                        )}
                      </span>
                    )}
                  </div>
                  {contact.notes && (
                    <>
                      <Separator />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-700 mb-2">Quick Notes</h3>
                        <p className="text-sm text-slate-600 whitespace-pre-wrap">{contact.notes}</p>
                      </div>
                    </>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* NOTES TAB */}
        <TabsContent value="notes">
          <div className="space-y-4">
            {/* Add note */}
            <Card className="border-slate-200">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Select value={newNoteType} onValueChange={setNewNoteType}>
                    <SelectTrigger className="h-8 w-40 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="general">General Note</SelectItem>
                      <SelectItem value="call_summary">Call Summary</SelectItem>
                      <SelectItem value="meeting_notes">Meeting Notes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Textarea
                  placeholder="Add a note about this contact..."
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  rows={3}
                  className="resize-none"
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={handleAddNote}
                    disabled={savingNote || !newNoteContent.trim()}
                    className="bg-indigo-600 hover:bg-indigo-700"
                  >
                    {savingNote ? "Saving..." : "Save Note"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Filter:</span>
              {(["all", "user", "ai"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setNoteFilter(f)}
                  className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                    noteFilter === f
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {f === "all" ? "All Notes" : f === "user" ? "Your Notes" : "AI Notes"}
                </button>
              ))}
            </div>

            {/* Notes list */}
            <div className="space-y-3">
              {filteredNotes.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">No notes yet — add one above</p>
              ) : filteredNotes.map((note) => (
                <Card key={note.id} className={`border ${note.source === "ai" ? "border-indigo-200 bg-indigo-50/30" : "border-slate-200"}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {note.source === "ai" ? (
                          <Sparkles className="h-4 w-4 text-indigo-500" />
                        ) : (
                          <StickyNote className="h-4 w-4 text-slate-400" />
                        )}
                        <Badge variant="secondary" className={`text-xs ${note.source === "ai" ? "bg-indigo-100 text-indigo-700" : ""}`}>
                          {note.source === "ai" ? "AI" : "You"}
                        </Badge>
                        <Badge variant="outline" className="text-xs capitalize">
                          {note.note_type?.replace("_", " ")}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1 ml-auto">
                        {note.source !== "ai" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => {
                              setEditingNote(note.id);
                              setEditNoteContent(note.content);
                            }}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-red-400 hover:text-red-600"
                          onClick={() => handleDeleteNote(note.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    {editingNote === note.id ? (
                      <div className="mt-2 space-y-2">
                        <Textarea
                          value={editNoteContent}
                          onChange={(e) => setEditNoteContent(e.target.value)}
                          rows={3}
                          className="resize-none text-sm"
                        />
                        <div className="flex gap-2 justify-end">
                          <Button size="sm" variant="outline" onClick={() => setEditingNote(null)}>
                            <X className="h-3 w-3 mr-1" /> Cancel
                          </Button>
                          <Button size="sm" onClick={() => handleUpdateNote(note.id)} className="bg-indigo-600 hover:bg-indigo-700">
                            <Check className="h-3 w-3 mr-1" /> Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{note.content}</p>
                    )}
                    <p className="mt-2 text-xs text-slate-400">{new Date(note.created_at).toLocaleString()}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ACTIVITIES TAB */}
        <TabsContent value="activities">
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setShowAddActivity(!showAddActivity)} variant="outline">
                <Plus className="h-4 w-4 mr-1" />
                Log Activity
              </Button>
            </div>

            {showAddActivity && (
              <Card className="border-indigo-200 bg-indigo-50/30">
                <CardContent className="p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select value={newActivity.type} onValueChange={(v) => setNewActivity({ ...newActivity, type: v })}>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="call">Phone Call</SelectItem>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="meeting">Meeting</SelectItem>
                        <SelectItem value="note">Note</SelectItem>
                        <SelectItem value="task">Task</SelectItem>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="Activity title..."
                      value={newActivity.title}
                      onChange={(e) => setNewActivity({ ...newActivity, title: e.target.value })}
                      className="h-9 text-sm"
                    />
                  </div>
                  <Textarea
                    placeholder="Description (optional)..."
                    value={newActivity.description}
                    onChange={(e) => setNewActivity({ ...newActivity, description: e.target.value })}
                    rows={2}
                    className="resize-none text-sm"
                  />
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="outline" onClick={() => setShowAddActivity(false)}>Cancel</Button>
                    <Button
                      size="sm"
                      onClick={handleAddActivity}
                      disabled={savingActivity || !newActivity.title.trim()}
                      className="bg-indigo-600 hover:bg-indigo-700"
                    >
                      {savingActivity ? "Saving..." : "Log Activity"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border-slate-200">
              <CardContent className="p-4 space-y-3">
                {activities.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-6">No activities logged yet</p>
                ) : activities.map((act) => (
                  <div key={act.id} className="flex items-start gap-3 py-2 border-b border-slate-100 last:border-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 flex-shrink-0">
                      <Calendar className="h-4 w-4 text-slate-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800">{act.title}</p>
                      {act.description && <p className="text-xs text-slate-500 mt-0.5">{act.description}</p>}
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline" className="text-xs capitalize">{act.type}</Badge>
                        <span className="text-xs text-slate-400">{new Date(act.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {!act.completed_at && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-green-600"
                          onClick={() => handleCompleteActivity(act.id)}
                          title="Mark complete"
                        >
                          <Check className="h-3 w-3" />
                        </Button>
                      )}
                      {act.completed_at && <Badge className="bg-green-100 text-green-700 text-xs">Done</Badge>}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* DEALS TAB */}
        <TabsContent value="deals">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {deals.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No deals yet</p>
              ) : deals.map((deal) => (
                <div key={deal.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{deal.title}</p>
                    <p className="text-xs text-slate-500">{deal.pipeline_stages?.name ?? ""}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {deal.value && (
                      <span className="text-sm font-semibold text-green-600">
                        {deal.currency} {Number(deal.value).toLocaleString()}
                      </span>
                    )}
                    <Badge variant={deal.status === "open" ? "default" : "secondary"} className="text-xs">
                      {deal.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* DOCUMENTS TAB */}
        <TabsContent value="documents">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-2">
              {contact.contact_documents.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No documents uploaded</p>
              ) : contact.contact_documents.map((doc) => (
                <a
                  key={doc.id}
                  href={doc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <FileText className="h-4 w-4 text-slate-400" />
                  <span className="text-sm text-slate-700">{doc.file_name}</span>
                  <Badge variant="secondary" className="ml-auto text-xs">{doc.file_type}</Badge>
                </a>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* PROJECTS TAB */}
        <TabsContent value="projects">
          <Card className="border-slate-200">
            <CardContent className="p-6 space-y-3">
              {projects.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No projects linked to this contact</p>
              ) : projects.map((p: any) => (
                <Link key={p.id} href={`/dashboard/projects/${p.id}`}
                  className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50 transition-colors">
                  <div>
                    <span className="text-xs font-mono text-slate-400 mr-2">{p.project_number}</span>
                    <span className="text-sm font-medium text-slate-800">{p.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px] capitalize">{p.status.replace("_", " ")}</Badge>
                    <span className="text-xs text-slate-500">{p.progress}%</span>
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SERVICE JOBS TAB */}
        <TabsContent value="service-jobs">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {serviceJobs.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No service jobs</p>
              ) : serviceJobs.map((sj: any) => (
                <Link key={sj.id} href={`/dashboard/service-planning/${sj.id}`}
                  className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50 transition-colors">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{sj.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="outline" className="text-[10px] capitalize">{sj.service_type || "general"}</Badge>
                      {sj.scheduled_date && (
                        <span className="text-xs text-slate-400">
                          <Calendar className="h-3 w-3 inline mr-0.5" />
                          {format(new Date(sj.scheduled_date), "MMM d, yyyy")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px] capitalize">{sj.priority || "normal"}</Badge>
                    <Badge className={`text-[10px] ${sj.status === "completed" ? "bg-green-100 text-green-700" : sj.status === "cancelled" ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"}`}>
                      {sj.status}
                    </Badge>
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SALES ORDERS TAB */}
        <TabsContent value="sales-orders">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {salesOrders.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No sales orders</p>
              ) : salesOrders.map((so: any) => (
                <Link key={so.id} href={`/dashboard/sales-orders/${so.id}`}
                  className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50 transition-colors">
                  <div>
                    <span className="text-xs font-mono text-slate-400 mr-2">{so.so_number}</span>
                    <span className="text-xs text-slate-500">{format(new Date(so.created_at), "MMM d, yyyy")}</span>
                    {so.delivery_date && <span className="text-xs text-slate-400 ml-2">ETA: {format(new Date(so.delivery_date), "MMM d")}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{so.currency} {Number(so.total || 0).toLocaleString()}</span>
                    <Badge variant="secondary" className="text-[10px] capitalize">{so.status}</Badge>
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* QUOTATIONS TAB */}
        <TabsContent value="quotations">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {quotations.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No quotations</p>
              ) : quotations.map((q: any) => (
                <Link key={q.id} href={`/dashboard/quotations/${q.id}`}
                  className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50 transition-colors">
                  <div>
                    <span className="text-xs font-mono text-slate-400 mr-2">{q.quotation_number}</span>
                    <span className="text-xs text-slate-500">{format(new Date(q.created_at), "MMM d, yyyy")}</span>
                    {q.valid_until && <span className="text-xs text-orange-500 ml-2">Valid until {format(new Date(q.valid_until), "MMM d")}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{q.currency} {Number(q.total || 0).toLocaleString()}</span>
                    <Badge variant="secondary" className="text-[10px] capitalize">{q.status}</Badge>
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ORDERS TAB */}
        <TabsContent value="orders">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {orders.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No orders</p>
              ) : orders.map((o: any) => (
                <div key={o.id} className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50">
                  <div>
                    <span className="text-sm font-medium text-slate-800">Order</span>
                    <span className="text-xs text-slate-500 ml-2">{format(new Date(o.created_at), "MMM d, yyyy")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{Number(o.total || 0).toLocaleString()}</span>
                    <Badge variant="secondary" className="text-[10px] capitalize">{o.status}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* MEETINGS TAB */}
        <TabsContent value="meetings">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {meetings.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No meetings</p>
              ) : meetings.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50">
                  <div>
                    <p className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                      <Video className="h-3.5 w-3.5 text-slate-400" />
                      {m.daily_room_name || "Meeting"}
                    </p>
                    {m.started_at && <span className="text-xs text-slate-500">{format(new Date(m.started_at), "MMM d, yyyy HH:mm")}</span>}
                    {m.transcript && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{m.transcript}</p>}
                  </div>
                  <Badge variant="secondary" className="text-[10px] capitalize">{m.status}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* COMMUNICATIONS TAB (merged calls + email threads + messages) */}
        <TabsContent value="communications">
          <div className="space-y-4">
            {calls.length > 0 && (
              <Card className="border-slate-200">
                <CardContent className="p-4">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-1.5">
                    <PhoneCall className="h-4 w-4" /> Calls ({calls.length})
                  </h3>
                  <div className="space-y-2">
                    {calls.map((c: any) => (
                      <div key={c.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                        <div>
                          <Badge variant="outline" className="text-[10px] capitalize mr-2">{c.direction}</Badge>
                          {c.created_at && <span className="text-xs text-slate-500">{format(new Date(c.created_at), "MMM d, HH:mm")}</span>}
                          {c.duration && <span className="text-xs text-slate-400 ml-2">{c.duration}s</span>}
                        </div>
                        <Badge variant="secondary" className="text-[10px] capitalize">{c.status}</Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {communications.length > 0 && (
              <Card className="border-slate-200">
                <CardContent className="p-4">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">Messages ({communications.length})</h3>
                  <div className="space-y-2">
                    {communications.map((comm) => (
                      <div key={comm.id} className={`flex ${comm.direction === "outbound" ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[80%] rounded-lg p-3 text-sm ${
                          comm.direction === "outbound" ? "bg-indigo-100 text-indigo-900" : "bg-slate-100 text-slate-800"
                        }`}>
                          <p>{comm.content}</p>
                          <p className="text-xs opacity-60 mt-1">{comm.channel} · {new Date(comm.created_at).toLocaleTimeString()}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {calls.length === 0 && communications.length === 0 && (
              <Card className="border-slate-200">
                <CardContent className="p-4">
                  <p className="text-sm text-slate-400 text-center py-6">No communications yet</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* PAYMENTS TAB */}
        <TabsContent value="payments">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {payments.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No payments</p>
              ) : payments.map((p: any) => (
                <div key={p.id} className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50">
                  <div>
                    <Badge variant="outline" className="text-[10px] capitalize mr-2">{p.direction}</Badge>
                    <span className="text-xs text-slate-500">{p.method}</span>
                    {p.reference && <span className="text-xs text-slate-400 ml-2">Ref: {p.reference}</span>}
                    {p.paid_at && <span className="text-xs text-slate-400 ml-2">{format(new Date(p.paid_at), "MMM d, yyyy")}</span>}
                  </div>
                  <span className={`text-sm font-semibold ${p.direction === "incoming" ? "text-green-600" : "text-red-600"}`}>
                    {p.direction === "incoming" ? "+" : "-"}{p.currency} {Number(p.amount || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* CLAIMS TAB */}
        <TabsContent value="claims">
          <Card className="border-slate-200">
            <CardContent className="p-4 space-y-3">
              {claims.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">No claims</p>
              ) : claims.map((cl: any) => (
                <Link key={cl.id} href={`/dashboard/expense-claims/${cl.id}`}
                  className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50 transition-colors">
                  <div>
                    <span className="text-xs font-mono text-slate-400 mr-2">{cl.claim_number}</span>
                    <Badge variant="outline" className="text-[10px] capitalize">{cl.claim_type}</Badge>
                    <span className="text-xs text-slate-500 ml-2">{format(new Date(cl.created_at), "MMM d, yyyy")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{cl.currency} {Number(cl.amount_claimed || 0).toLocaleString()}</span>
                    <Badge variant="secondary" className="text-[10px] capitalize">{cl.status}</Badge>
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
