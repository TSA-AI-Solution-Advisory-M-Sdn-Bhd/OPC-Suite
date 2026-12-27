"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Loader2, Trash2, Star, Users, Building2 } from "lucide-react";

interface Member {
  id: string;
  member_type: string;
  role: string;
  is_lead: boolean;
  employees: { id: string; name: string; email: string; position: string } | null;
  contacts: { id: string; name: string; company: string; email: string } | null;
}

export function ProjectTeamTab({ projectId }: { projectId: string }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [memberType, setMemberType] = useState<"employee" | "contact">("employee");
  const [employees, setEmployees] = useState<{ id: string; name: string; position: string }[]>([]);
  const [contacts, setContacts] = useState<{ id: string; name: string; company: string }[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [role, setRole] = useState("Member");

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/members`);
    if (!res.ok) return;
    setMembers(await res.json());
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!adding) return;
    fetch("/api/hrm/employees").then((r) => r.json()).then((d) => setEmployees(Array.isArray(d) ? d : d.data || []));
    fetch("/api/contacts?limit=200").then((r) => r.json()).then((d) => setContacts(Array.isArray(d) ? d : d.data || []));
  }, [adding]);

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) { toast.error("Select a member"); return; }
    const payload: Record<string, unknown> = { member_type: memberType, role };
    if (memberType === "employee") payload.employee_id = selectedId;
    else payload.contact_id = selectedId;

    const res = await fetch(`/api/projects/${projectId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) { toast.error("Failed"); return; }
    setAdding(false);
    setSelectedId("");
    setRole("Member");
    load();
    toast.success("Member added");
  }

  async function removeMember(memberId: string) {
    const res = await fetch(`/api/projects/${projectId}/members?member_id=${memberId}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Failed"); return; }
    load();
    toast.success("Removed");
  }

  if (loading) return <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading…</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-slate-700">Team ({members.length})</h3>
        <Button size="sm" variant="outline" onClick={() => setAdding(!adding)}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Add Member
        </Button>
      </div>

      {adding && (
        <Card className="rounded-xl">
          <CardContent className="p-4">
            <form onSubmit={addMember} className="space-y-3">
              <div className="flex gap-2">
                <Button type="button" size="sm" variant={memberType === "employee" ? "default" : "outline"}
                  onClick={() => { setMemberType("employee"); setSelectedId(""); }}>
                  <Users className="h-3.5 w-3.5 mr-1" /> Employee
                </Button>
                <Button type="button" size="sm" variant={memberType === "contact" ? "default" : "outline"}
                  onClick={() => { setMemberType("contact"); setSelectedId(""); }}>
                  <Building2 className="h-3.5 w-3.5 mr-1" /> Contact
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-500">{memberType === "employee" ? "Employee" : "Contact"} *</label>
                  <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm">
                    <option value="">— Select —</option>
                    {memberType === "employee"
                      ? employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.position})</option>)
                      : contacts.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company ? ` — ${c.company}` : ""}</option>)
                    }
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500">Role</label>
                  <Input value={role} onChange={(e) => setRole(e.target.value)} className="mt-1"
                    placeholder="e.g. Project Manager" />
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm">Add</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {members.length === 0 ? (
        <Card className="rounded-xl"><CardContent className="py-10 text-center text-slate-400">No team members yet</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {members.map((m) => {
            const name = m.employees?.name || m.contacts?.name || "Unknown";
            const sub = m.employees?.position || m.contacts?.company || "";
            return (
              <Card key={m.id} className="rounded-xl">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-semibold text-sm shrink-0">
                    {name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                      {name} {m.is_lead && <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />}
                    </p>
                    <p className="text-xs text-slate-500">{sub}</p>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">{m.role}</Badge>
                  <Badge className={`text-[10px] ${m.member_type === "employee" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"}`}>
                    {m.member_type === "employee" ? "Internal" : "External"}
                  </Badge>
                  <button onClick={() => removeMember(m.id)} className="text-slate-300 hover:text-red-500 transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
