"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  FileText,
  Upload,
  Search,
  Filter,
  Loader2,
  Trash2,
  Download,
  X,
  File,
  Image,
  FileSpreadsheet,
  FolderPlus,
  Folder,
  FolderOpen,
  ChevronRight,
  Home,
  MoreVertical,
  Pencil,
  Move,
  ArrowLeft,
} from "lucide-react";
import { formatBytes, formatDate } from "@/lib/utils";

const DOC_CATEGORIES = [
  "receipt",
  "customer_invoice",
  "supplier_invoice",
  "contract",
  "quotation",
  "purchase_order",
  "delivery_order",
  "report",
  "certificate",
  "other",
] as const;

const CATEGORY_COLOR: Record<string, string> = {
  receipt: "bg-orange-50 text-orange-700 border-orange-200",
  customer_invoice: "bg-blue-50 text-blue-700 border-blue-200",
  supplier_invoice: "bg-purple-50 text-purple-700 border-purple-200",
  contract: "bg-emerald-50 text-emerald-700 border-emerald-200",
  quotation: "bg-amber-50 text-amber-700 border-amber-200",
  purchase_order: "bg-cyan-50 text-cyan-700 border-cyan-200",
  delivery_order: "bg-teal-50 text-teal-700 border-teal-200",
  report: "bg-indigo-50 text-indigo-700 border-indigo-200",
  certificate: "bg-pink-50 text-pink-700 border-pink-200",
  other: "bg-gray-50 text-gray-600 border-gray-200",
};

const FOLDER_COLORS = [
  "#6366f1", "#3b82f6", "#06b6d4", "#10b981", "#f59e0b",
  "#ef4444", "#ec4899", "#8b5cf6", "#64748b",
];

interface DocumentRecord {
  id: string;
  name: string;
  file_type: string | null;
  size_bytes: number;
  doc_category: string | null;
  description: string | null;
  tags: string[] | null;
  created_at: string;
  storage_path: string;
  folder_id: string | null;
}

interface FolderRecord {
  id: string;
  name: string;
  parent_id: string | null;
  color: string;
  created_at: string;
}

interface BreadcrumbItem {
  id: string | null;
  name: string;
}

function getFileIcon(fileType: string | null) {
  if (!fileType) return <File className="h-5 w-5 text-slate-500" />;
  if (fileType.includes("pdf")) return <FileText className="h-5 w-5 text-red-500" />;
  if (fileType.startsWith("image/")) return <Image className="h-5 w-5 text-emerald-500" />;
  if (fileType.includes("spreadsheet") || fileType.includes("excel") || fileType.includes("csv"))
    return <FileSpreadsheet className="h-5 w-5 text-green-600" />;
  if (fileType.includes("word") || fileType.includes("document"))
    return <FileText className="h-5 w-5 text-blue-600" />;
  return <File className="h-5 w-5 text-slate-500" />;
}

export function DocumentsDashboardView() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showUpload, setShowUpload] = useState(false);
  const [showNewFolder, setShowNewFolder] = useState(false);

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
    { id: null, name: "My Documents" },
  ]);

  const [contextMenu, setContextMenu] = useState<{
    type: "folder" | "file";
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const load = useCallback(async () => {
    setLoading(true);

    const folderParam = currentFolderId || "root";
    const [foldersRes, docsRes] = await Promise.all([
      fetch(`/api/documents/folders?parent_id=${folderParam}`),
      (() => {
        const params = new URLSearchParams({ page: "1", limit: "100", folder_id: folderParam });
        if (categoryFilter !== "all") params.set("category", categoryFilter);
        if (search.trim()) params.set("search", search.trim());
        return fetch(`/api/documents?${params}`);
      })(),
    ]);

    if (foldersRes.ok) {
      setFolders(await foldersRes.json());
    }
    if (docsRes.ok) {
      const json = await docsRes.json();
      setDocuments(json.data ?? []);
      setTotal(json.count ?? 0);
    }
    setLoading(false);
  }, [currentFolderId, categoryFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    function handleClick() { setContextMenu(null); }
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  function navigateToFolder(folderId: string | null, folderName: string) {
    if (folderId === null) {
      setBreadcrumbs([{ id: null, name: "My Documents" }]);
    } else {
      const existingIdx = breadcrumbs.findIndex((b) => b.id === folderId);
      if (existingIdx >= 0) {
        setBreadcrumbs(breadcrumbs.slice(0, existingIdx + 1));
      } else {
        setBreadcrumbs([...breadcrumbs, { id: folderId, name: folderName }]);
      }
    }
    setCurrentFolderId(folderId);
  }

  async function handleDeleteFolder(id: string) {
    if (!confirm("Delete this folder? Files inside will be moved to root.")) return;
    const res = await fetch(`/api/documents/folders/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Folder deleted");
      load();
    } else {
      toast.error("Failed to delete folder");
    }
  }

  async function handleRenameFolder(id: string) {
    if (!renameValue.trim()) return;
    const res = await fetch(`/api/documents/folders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    if (res.ok) {
      toast.success("Folder renamed");
      setRenamingFolder(null);
      load();
    } else {
      toast.error("Failed to rename");
    }
  }

  async function handleDeleteDoc(id: string) {
    if (!confirm("Delete this document?")) return;
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Document deleted");
      load();
    } else {
      toast.error("Failed to delete");
    }
  }

  async function handleMoveDoc(docId: string, targetFolderId: string | null) {
    const res = await fetch(`/api/documents/${docId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_id: targetFolderId }),
    });
    if (res.ok) {
      toast.success("Document moved");
      load();
    } else {
      toast.error("Failed to move document");
    }
  }

  const totalSize = documents.reduce((s, d) => s + (d.size_bytes || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <FileText className="h-6 w-6 text-indigo-600" />
            Documents
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {total} files · {formatBytes(totalSize)} · {folders.length} folder{folders.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowNewFolder(true)}
            className="border-slate-200"
          >
            <FolderPlus className="h-4 w-4 mr-2" />
            New Folder
          </Button>
          <Button
            onClick={() => setShowUpload(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Upload className="h-4 w-4 mr-2" />
            Upload
          </Button>
        </div>
      </div>

      {/* Breadcrumbs */}
      <div className="flex items-center gap-1 text-sm">
        {breadcrumbs.map((crumb, i) => (
          <div key={crumb.id ?? "root"} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
            <button
              onClick={() => navigateToFolder(crumb.id, crumb.name)}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-colors ${
                i === breadcrumbs.length - 1
                  ? "bg-indigo-50 text-indigo-700 font-medium"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {i === 0 ? <Home className="h-3.5 w-3.5" /> : <Folder className="h-3.5 w-3.5" />}
              {crumb.name}
            </button>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        {currentFolderId && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const parent = breadcrumbs[breadcrumbs.length - 2];
              if (parent) navigateToFolder(parent.id, parent.name);
            }}
            className="text-slate-500"
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
        )}
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search files…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Categories</option>
          {DOC_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{cat.replace(/_/g, " ")}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm p-6">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <>
          {/* Folders Grid */}
          {folders.length > 0 && (
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Folders</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="group relative crm-shell rounded-xl p-4 cursor-pointer hover:shadow-md transition-all border-2 border-transparent hover:border-indigo-200"
                    onClick={() => {
                      if (renamingFolder !== folder.id) {
                        navigateToFolder(folder.id, folder.name);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenu({ type: "folder", id: folder.id, x: e.clientX, y: e.clientY });
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <FolderOpen className="h-8 w-8 shrink-0" style={{ color: folder.color }} />
                      <div className="min-w-0 flex-1">
                        {renamingFolder === folder.id ? (
                          <Input
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleRenameFolder(folder.id);
                              if (e.key === "Escape") setRenamingFolder(null);
                            }}
                            onBlur={() => setRenamingFolder(null)}
                            autoFocus
                            className="h-7 text-sm"
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <p className="text-sm font-medium text-slate-800 truncate">{folder.name}</p>
                        )}
                        <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(folder.created_at)}</p>
                      </div>
                    </div>
                    <button
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-slate-100 transition-all"
                      onClick={(e) => {
                        e.stopPropagation();
                        setContextMenu({ type: "folder", id: folder.id, x: e.clientX, y: e.clientY });
                      }}
                    >
                      <MoreVertical className="h-4 w-4 text-slate-400" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Files Table */}
          {documents.length === 0 && folders.length === 0 ? (
            <div className="text-center py-16 crm-shell rounded-2xl">
              <Folder className="h-12 w-12 mx-auto mb-3 text-slate-300" />
              <p className="text-slate-400">This folder is empty</p>
              <div className="mt-3 flex items-center justify-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowNewFolder(true)}
                >
                  <FolderPlus className="h-4 w-4 mr-1" /> New Folder
                </Button>
                <Button
                  size="sm"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={() => setShowUpload(true)}
                >
                  <Upload className="h-4 w-4 mr-1" /> Upload File
                </Button>
              </div>
            </div>
          ) : documents.length > 0 && (
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Files</p>
              <div className="crm-shell rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/50">
                        <th className="text-left p-3 font-medium text-slate-600">File</th>
                        <th className="text-left p-3 font-medium text-slate-600">Category</th>
                        <th className="text-left p-3 font-medium text-slate-600 hidden md:table-cell">Tags</th>
                        <th className="text-left p-3 font-medium text-slate-600">Size</th>
                        <th className="text-left p-3 font-medium text-slate-600 hidden sm:table-cell">Date</th>
                        <th className="p-3" />
                      </tr>
                    </thead>
                    <tbody>
                      {documents.map((doc) => (
                        <tr
                          key={doc.id}
                          className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors"
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                                {getFileIcon(doc.file_type)}
                              </div>
                              <div className="min-w-0">
                                <span className="font-medium text-slate-800 truncate block max-w-[200px]">
                                  {doc.name}
                                </span>
                                {doc.description && (
                                  <span className="text-xs text-slate-400 truncate block max-w-[200px]">
                                    {doc.description}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            <Badge
                              className={`text-xs border ${
                                CATEGORY_COLOR[doc.doc_category || "other"] ?? CATEGORY_COLOR.other
                              }`}
                            >
                              {(doc.doc_category || "other").replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="p-3 hidden md:table-cell">
                            <div className="flex flex-wrap gap-1">
                              {(doc.tags || []).slice(0, 3).map((t) => (
                                <Badge key={t} variant="secondary" className="text-xs font-normal">{t}</Badge>
                              ))}
                            </div>
                          </td>
                          <td className="p-3 text-slate-500 text-xs whitespace-nowrap">
                            {formatBytes(doc.size_bytes || 0)}
                          </td>
                          <td className="p-3 text-slate-500 text-xs hidden sm:table-cell whitespace-nowrap">
                            {formatDate(doc.created_at)}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1">
                              <a
                                href={`/api/documents/${doc.id}/download`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex"
                              >
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-indigo-600 hover:text-indigo-700"
                                  title="Download"
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                              </a>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                onClick={() => handleDeleteDoc(doc.id)}
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-white rounded-xl shadow-lg border border-slate-200 py-1 w-44"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.type === "folder" && (
            <>
              <button
                className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center gap-2"
                onClick={() => {
                  const folder = folders.find((f) => f.id === contextMenu.id);
                  setRenameValue(folder?.name || "");
                  setRenamingFolder(contextMenu.id);
                  setContextMenu(null);
                }}
              >
                <Pencil className="h-3.5 w-3.5" /> Rename
              </button>
              <button
                className="w-full text-left px-4 py-2 text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
                onClick={() => {
                  handleDeleteFolder(contextMenu.id);
                  setContextMenu(null);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </>
          )}
        </div>
      )}

      {/* New Folder Modal */}
      {showNewFolder && (
        <NewFolderModal
          parentId={currentFolderId}
          onClose={() => setShowNewFolder(false)}
          onCreated={load}
        />
      )}

      {/* Upload Modal */}
      {showUpload && (
        <UploadDocumentModal
          folderId={currentFolderId}
          onClose={() => setShowUpload(false)}
          onUploaded={load}
        />
      )}
    </div>
  );
}

/* ─── New Folder Modal ─── */
function NewFolderModal({
  parentId,
  onClose,
  onCreated,
}: {
  parentId: string | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6366f1");
  const [creating, setCreating] = useState(false);

  async function handleCreate() {
    if (!name.trim()) {
      toast.error("Please enter a folder name");
      return;
    }
    setCreating(true);
    const res = await fetch("/api/documents/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), parent_id: parentId, color }),
    });
    setCreating(false);
    if (res.ok) {
      toast.success("Folder created");
      onCreated();
      onClose();
    } else {
      const json = await res.json().catch(() => ({}));
      toast.error(json.error || "Failed to create folder");
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <FolderPlus className="h-5 w-5 text-indigo-600" />
            New Folder
          </h2>
          <Button size="sm" variant="ghost" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Folder Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Invoices 2026"
              autoFocus
              className="mt-1"
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Color</label>
            <div className="flex gap-2 mt-2">
              {FOLDER_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full border-2 transition-all ${
                    color === c ? "border-slate-800 scale-110" : "border-transparent"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-slate-100">
          <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
          <Button
            onClick={handleCreate}
            disabled={creating}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Create
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ─── Upload Document Modal ─── */
function UploadDocumentModal({
  folderId,
  onClose,
  onUploaded,
}: {
  folderId: string | null;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState("other");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [contactId, setContactId] = useState("");
  const [contacts, setContacts] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    fetch("/api/contacts").then(async (r) => {
      if (r.ok) {
        const j = await r.json();
        setContacts(Array.isArray(j) ? j : j.data ?? []);
      }
    });
  }, []);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length) setFiles((prev) => [...prev, ...selected]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const selected = Array.from(e.dataTransfer.files ?? []);
    if (selected.length) setFiles((prev) => [...prev, ...selected]);
  }

  function removeFile(idx: number) {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleUpload() {
    if (files.length === 0) { toast.error("Select at least one file"); return; }
    setUploading(true);
    let success = 0, failed = 0;

    for (const file of files) {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", category);
      formData.append("description", description);
      formData.append("tags", tags);
      if (contactId) formData.append("contact_id", contactId);
      if (folderId) formData.append("folder_id", folderId);

      const res = await fetch("/api/documents/upload", { method: "POST", body: formData });
      if (res.ok) success++; else failed++;
    }

    setUploading(false);
    if (success > 0) { toast.success(`${success} file(s) uploaded`); onUploaded(); onClose(); }
    if (failed > 0) toast.error(`${failed} upload(s) failed`);
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Upload className="h-5 w-5 text-indigo-600" />
            Upload File
          </h2>
          <Button size="sm" variant="ghost" onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="w-full flex flex-col items-center justify-center gap-3 py-8 px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors cursor-pointer"
          >
            <div className="p-3 rounded-full bg-indigo-50"><Upload className="h-6 w-6 text-indigo-600" /></div>
            <p className="text-sm font-medium text-slate-700">Drop files here or click to select</p>
            <p className="text-xs text-slate-400">PDF, images, DOCX, XLSX — max 25 MB each</p>
          </button>

          {files.length > 0 && (
            <div className="space-y-2">
              {files.map((f, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-sm truncate flex-1">{f.name}</span>
                  <Button size="sm" variant="ghost" className="text-slate-500 hover:text-red-600 shrink-0" onClick={() => removeFile(i)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-slate-700">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white">
              {DOC_CATEGORIES.map((cat) => (<option key={cat} value={cat}>{cat.replace(/_/g, " ")}</option>))}
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Description</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional description" className="mt-1" />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Link to Contact</label>
            <select value={contactId} onChange={(e) => setContactId(e.target.value)} className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white">
              <option value="">None</option>
              {contacts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Tags (comma-separated)</label>
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. invoice, 2026" className="mt-1" />
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-slate-100">
          <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
          <Button onClick={handleUpload} disabled={uploading || files.length === 0} className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white">
            {uploading ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Uploading…</> : <>Upload {files.length} file(s)</>}
          </Button>
        </div>
      </div>
    </div>
  );
}
