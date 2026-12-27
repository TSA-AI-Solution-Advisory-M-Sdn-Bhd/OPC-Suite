"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { CALENDAR_PALETTE, type UserCalendar } from "../types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** If provided, the dialog edits this calendar instead of creating a new one. */
  editing?: UserCalendar | null;
  onSaved: (calendar: UserCalendar) => void;
}

export function CalendarFormDialog({ open, onOpenChange, editing, onSaved }: Props) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(CALENDAR_PALETTE[0]);
  const [saving, setSaving] = useState(false);

  // Reset/populate when the dialog opens
  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? "");
    setColor(editing?.color ?? CALENDAR_PALETTE[0]);
  }, [open, editing]);

  async function handleSave() {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    try {
      const url = editing ? `/api/calendars/${editing.id}` : "/api/calendars";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), color }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error ?? "Failed to save calendar");
        return;
      }
      const data: UserCalendar = await res.json();
      onSaved(data);
      onOpenChange(false);
      toast.success(editing ? "Calendar updated" : "Calendar created");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit calendar" : "Add calendar"}
      description={editing
        ? "Rename or recolor this calendar."
        : "Create a new calendar to organise your personal events."}
      desktopWidth="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : editing ? "Save" : "Add calendar"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cal-name">Name</Label>
          <Input
            id="cal-name"
            placeholder="e.g. Personal, Family, Travel"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <Label>Color</Label>
          <div className="flex flex-wrap gap-2">
            {CALENDAR_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-8 h-8 rounded-full transition-all ring-offset-2 ${
                  color === c ? "ring-2 ring-slate-800 scale-110" : "hover:scale-110"
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
