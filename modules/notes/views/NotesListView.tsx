"use client";

import { useState, useMemo, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Search, StickyNote, Plus, Trash2, User, Bot, X, Pencil, Save, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import Link from "next/link";

interface Note {
  id: string;
  content: string;
  source: string;
  note_type: string;
  contact_id: string | null;
  created_at: string;
  updated_at: string;
  contacts: { id: string; name: string } | null;
}

interface Props {
  initialNotes: Note[];
  contacts: { id: string; name: string }[];
}

export function NotesListView({ initialNotes, contacts }: Props) {
  const [notes, setNotes] = useState(initialNotes);
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newContent, setNewContent] = useState("");
  const [newContactId, setNewContactId] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    if (!search.trim()) return notes;
    const q = search.toLowerCase();
    return notes.filter(
      (n) =>
        n.content.toLowerCase().includes(q) ||
        n.contacts?.name.toLowerCase().includes(q) ||
        n.note_type.toLowerCase().includes(q)
    );
  }, [notes, search]);

  const createNote = useCallback(async () => {
    if (!newContent.trim()) { toast.error("Content is required"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: newContent,
          contact_id: newContactId || null,
          source: "user",
          note_type: "general",
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const note = await res.json();
      const contact = contacts.find((c) => c.id === newContactId);
      setNotes((prev) => [{ ...note, contacts: contact ?? null }, ...prev]);
      setNewContent("");
      setNewContactId("");
      setShowNew(false);
      toast.success("Note created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create note");
    } finally {
      setSaving(false);
    }
  }, [newContent, newContactId, contacts]);

  const deleteNote = useCallback(async (id: string) => {
    if (!confirm("Delete this note?")) return;
    const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Failed to delete"); return; }
    setNotes((prev) => prev.filter((n) => n.id !== id));
    toast.success("Note deleted");
  }, []);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editNoteType, setEditNoteType] = useState("");
  const [editContactId, setEditContactId] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const startEditNote = useCallback((note: Note) => {
    setEditContent(note.content);
    setEditNoteType(note.note_type);
    setEditContactId(note.contact_id ?? "");
    setEditingId(note.id);
  }, []);

  const saveEditNote = useCallback(async () => {
    if (!editingId) return;
    if (!editContent.trim()) { toast.error("Content is required"); return; }
    setSavingEdit(true);
    const res = await fetch(`/api/notes/${editingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: editContent,
        note_type: editNoteType || "general",
        contact_id: editContactId || null,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      const contact = contacts.find((c) => c.id === updated.contact_id);
      setNotes((prev) =>
        prev.map((n) => n.id === editingId ? { ...updated, contacts: contact ?? null } : n)
      );
      setEditingId(null);
      toast.success("Note updated");
    } else {
      toast.error("Failed to save");
    }
    setSavingEdit(false);
  }, [editingId, editContent, editNoteType, editContactId, contacts]);

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Notes</h1>
          <p className="mt-1 text-sm text-slate-500">{notes.length} notes</p>
        </div>
        <Button onClick={() => setShowNew(!showNew)} className="rounded-xl bg-indigo-600 shadow-md shadow-indigo-500/30 hover:bg-indigo-700">
          {showNew ? <X className="h-4 w-4 mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
          {showNew ? "Cancel" : "New Note"}
        </Button>
      </div>

      {showNew && (
        <Card className="border-indigo-200 rounded-2xl">
          <CardContent className="p-5 space-y-4">
            <Textarea
              placeholder="Write your note here..."
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              rows={4}
              className="rounded-xl"
            />
            <div className="flex items-center gap-3">
              <select
                value={newContactId}
                onChange={(e) => setNewContactId(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">No linked contact</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <Button onClick={createNote} disabled={saving} className="rounded-xl bg-indigo-600 hover:bg-indigo-700">
                {saving ? "Saving..." : "Save Note"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input placeholder="Search notes..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((note) => {
          const isEditing = editingId === note.id;

          if (isEditing) {
            return (
              <Card key={note.id} className="border-indigo-200 rounded-2xl bg-indigo-50/30">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-700">Edit Note</span>
                    <div className="flex gap-2">
                      <Button size="sm" className="h-7 gap-1 text-xs" onClick={saveEditNote} disabled={savingEdit}>
                        {savingEdit ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => setEditingId(null)} disabled={savingEdit}>
                        <X className="h-3 w-3" /> Cancel
                      </Button>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Content *</Label>
                    <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={4} className="text-sm" />
                  </div>
                  <div>
                    <Label className="text-xs">Note Type</Label>
                    <select value={editNoteType} onChange={(e) => setEditNoteType(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
                      <option value="general">General</option>
                      <option value="meeting">Meeting</option>
                      <option value="call">Call</option>
                      <option value="follow_up">Follow Up</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Contact</Label>
                    <select value={editContactId} onChange={(e) => setEditContactId(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
                      <option value="">No linked contact</option>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </CardContent>
              </Card>
            );
          }

          return (
            <Card key={note.id} className="border-slate-200/80 rounded-2xl hover:border-indigo-200 transition-colors group">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Badge className={cn("rounded-full text-[10px]", note.source === "ai" ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-600")}>
                      {note.source === "ai" ? <Bot className="h-3 w-3 mr-1" /> : <User className="h-3 w-3 mr-1" />}
                      {note.source === "ai" ? "AI" : "Manual"}
                    </Badge>
                    <Badge className="rounded-full text-[10px] bg-slate-50 text-slate-500">{note.note_type}</Badge>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => startEditNote(note)} className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => deleteNote(note.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors" title="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-sm text-slate-800 whitespace-pre-wrap line-clamp-6">{note.content}</div>
                <div className="flex items-center gap-3 mt-4 text-xs text-slate-400">
                  {note.contacts && (
                    <Link href={`/dashboard/contacts/${note.contacts.id}`} className="text-indigo-500 hover:underline flex items-center gap-1">
                      <StickyNote className="h-3 w-3" />{note.contacts.name}
                    </Link>
                  )}
                  <span>{new Date(note.created_at).toLocaleDateString()}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
        {filtered.length === 0 && (
          <div className="col-span-full py-12 text-center text-slate-400">No notes found</div>
        )}
      </div>
    </div>
  );
}
