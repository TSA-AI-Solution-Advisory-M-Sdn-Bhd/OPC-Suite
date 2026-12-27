"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Upload, FileText, Loader2, CheckCircle, AlertCircle, X,
  ChevronDown, ChevronRight, Eye, Trash2, Check, ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Statement {
  id: string;
  bank_name: string | null;
  account_number: string | null;
  file_name: string;
  currency: string;
  period_from: string | null;
  period_to: string | null;
  total_transactions: number;
  matched_count: number;
  unmatched_count: number;
  status: string;
  created_at: string;
}

interface Transaction {
  id: string;
  transaction_date: string;
  description: string;
  reference: string | null;
  amount: number;
  balance: number | null;
  match_status: string;
  matched_payment_id: string | null;
  confidence: number | null;
  confirmed_account_id: string | null;
  confirmed_category: string | null;
  user_notes: string | null;
}

interface ParsedTx {
  transaction_date: string;
  description: string;
  reference: string;
  amount: number;
  balance?: number;
}

const STATUS_STYLES: Record<string, string> = {
  matched: "bg-green-100 text-green-700",
  confirmed: "bg-green-100 text-green-700",
  suggested: "bg-yellow-100 text-yellow-700",
  unmatched: "bg-red-100 text-red-700",
  ignored: "bg-slate-100 text-slate-500",
};

export function BankReconciliationView() {
  const [statements, setStatements] = useState<Statement[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [step, setStep] = useState<"list" | "preview" | "review">("list");
  const [parsedData, setParsedData] = useState<{ file_name: string; transactions: ParsedTx[] } | null>(null);
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [activeStmt, setActiveStmt] = useState<(Statement & { transactions: Transaction[] }) | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadStatements = useCallback(async () => {
    try {
      const res = await fetch("/api/accounting/bank-statements");
      const data = await res.json();
      setStatements(Array.isArray(data) ? data : []);
    } catch { toast.error("Failed to load statements"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadStatements(); }, [loadStatements]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/accounting/bank-statements/parse", { method: "POST", body: fd });
      if (!res.ok) { const err = await res.json(); toast.error(err.error || "Parse failed"); return; }
      const data = await res.json();
      setParsedData(data);
      setStep("preview");
    } catch { toast.error("Upload failed"); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function handleImport() {
    if (!parsedData) return;
    setUploading(true);
    try {
      const res = await fetch("/api/accounting/bank-statements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bank_name: bankName || null,
          account_number: accountNumber || null,
          file_name: parsedData.file_name,
          transactions: parsedData.transactions,
        }),
      });
      if (!res.ok) { toast.error("Import failed"); return; }
      const created = await res.json();
      setStatements((prev) => [created, ...prev]);
      setParsedData(null);
      setStep("list");
      setBankName("");
      setAccountNumber("");
      toast.success(`Imported ${parsedData.transactions.length} transactions`);
    } catch { toast.error("Import failed"); }
    finally { setUploading(false); }
  }

  async function openStatement(id: string) {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/accounting/bank-statements/${id}`);
      const data = await res.json();
      setActiveStmt(data);
      setStep("review");
    } catch { toast.error("Failed to load"); }
    finally { setLoadingDetail(false); }
  }

  async function updateTransaction(txId: string, payload: Record<string, unknown>) {
    if (!activeStmt) return;
    const res = await fetch(`/api/accounting/bank-statements/${activeStmt.id}/transactions/${txId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated = await res.json();
      setActiveStmt((prev) => prev ? {
        ...prev,
        transactions: prev.transactions.map((t) => t.id === txId ? updated : t),
      } : prev);
      toast.success("Updated");
    } else { toast.error("Failed"); }
  }

  async function deleteStatement(id: string) {
    if (!confirm("Delete this statement and all its transactions?")) return;
    const res = await fetch(`/api/accounting/bank-statements/${id}`, { method: "DELETE" });
    if (res.ok) {
      setStatements((prev) => prev.filter((s) => s.id !== id));
      toast.success("Deleted");
    } else toast.error("Failed to delete");
  }

  const fmt = (n: number) => new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  if (step === "preview" && parsedData) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-800">Preview: {parsedData.file_name}</h3>
          <Button variant="ghost" size="sm" onClick={() => { setStep("list"); setParsedData(null); }}><X className="h-4 w-4 mr-1" /> Cancel</Button>
        </div>

        <Card className="border-slate-200/80 rounded-xl">
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <div><Label className="text-xs">Bank Name</Label><Input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. Maybank" className="h-9 rounded-lg" /></div>
              <div><Label className="text-xs">Account Number</Label><Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="e.g. 1234567890" className="h-9 rounded-lg" /></div>
              <div className="flex items-end">
                <div className="text-sm text-slate-600"><strong>{parsedData.transactions.length}</strong> transactions parsed</div>
              </div>
            </div>

            <div className="max-h-80 overflow-auto border rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 sticky top-0 text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-left">Description</th>
                    <th className="px-3 py-2 text-left">Reference</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedData.transactions.slice(0, 50).map((tx, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="px-3 py-1.5 text-slate-500">{tx.transaction_date}</td>
                      <td className="px-3 py-1.5 text-slate-700 truncate max-w-xs">{tx.description}</td>
                      <td className="px-3 py-1.5 text-slate-400">{tx.reference || "—"}</td>
                      <td className={cn("px-3 py-1.5 text-right font-medium", tx.amount >= 0 ? "text-green-600" : "text-red-500")}>{fmt(tx.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsedData.transactions.length > 50 && (
                <div className="px-3 py-2 text-xs text-slate-400 text-center">Showing first 50 of {parsedData.transactions.length}…</div>
              )}
            </div>

            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" className="rounded-lg" onClick={() => { setStep("list"); setParsedData(null); }}>Cancel</Button>
              <Button size="sm" className="rounded-lg bg-indigo-600 hover:bg-indigo-700" onClick={handleImport} disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Upload className="h-4 w-4 mr-1" />}
                Import & Auto-Match
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === "review" && activeStmt) {
    const txns = activeStmt.transactions;
    const matchedCount = txns.filter((t) => ["matched", "confirmed", "ignored"].includes(t.match_status)).length;
    const suggestedCount = txns.filter((t) => t.match_status === "suggested").length;
    const unmatchedCount = txns.filter((t) => t.match_status === "unmatched").length;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-800">{activeStmt.file_name}</h3>
            <p className="text-xs text-slate-400">{activeStmt.bank_name} · {activeStmt.account_number} · {txns.length} transactions</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { setActiveStmt(null); setStep("list"); }}><X className="h-4 w-4 mr-1" /> Back</Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card className="border-green-200 rounded-xl"><CardContent className="p-3 text-center">
            <div className="text-2xl font-bold text-green-600">{matchedCount}</div>
            <div className="text-xs text-slate-500">Matched / Confirmed</div>
          </CardContent></Card>
          <Card className="border-yellow-200 rounded-xl"><CardContent className="p-3 text-center">
            <div className="text-2xl font-bold text-yellow-600">{suggestedCount}</div>
            <div className="text-xs text-slate-500">Suggested (needs review)</div>
          </CardContent></Card>
          <Card className="border-red-200 rounded-xl"><CardContent className="p-3 text-center">
            <div className="text-2xl font-bold text-red-500">{unmatchedCount}</div>
            <div className="text-xs text-slate-500">Unmatched</div>
          </CardContent></Card>
        </div>

        <Card className="border-slate-200/80 rounded-xl overflow-hidden">
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-xs" data-no-scroll>
              <thead className="bg-slate-50 sticky top-0 text-slate-400 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Description</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-center">Status</th>
                  <th className="px-3 py-2 text-center">Confidence</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {txns.map((tx) => (
                  <tr key={tx.id} className={cn("hover:bg-slate-50", tx.match_status === "unmatched" && "bg-red-50/30", tx.match_status === "suggested" && "bg-yellow-50/30")}>
                    <td className="px-3 py-2 text-slate-500">{tx.transaction_date}</td>
                    <td className="px-3 py-2 text-slate-700 max-w-xs truncate">{tx.description}</td>
                    <td className={cn("px-3 py-2 text-right font-medium", Number(tx.amount) >= 0 ? "text-green-600" : "text-red-500")}>{fmt(Number(tx.amount))}</td>
                    <td className="px-3 py-2 text-center"><Badge className={cn("text-[10px]", STATUS_STYLES[tx.match_status] ?? "")}>{tx.match_status}</Badge></td>
                    <td className="px-3 py-2 text-center text-slate-400">{tx.confidence ? `${Math.round(tx.confidence * 100)}%` : "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex gap-1 justify-end">
                        {tx.match_status === "suggested" && (
                          <>
                            <button onClick={() => updateTransaction(tx.id, { match_status: "confirmed" })}
                              className="p-1 rounded text-green-600 hover:bg-green-50" title="Confirm match">
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button onClick={() => updateTransaction(tx.id, { match_status: "unmatched", matched_payment_id: null, confidence: null })}
                              className="p-1 rounded text-red-500 hover:bg-red-50" title="Reject match">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {tx.match_status === "unmatched" && (
                          <button onClick={() => updateTransaction(tx.id, { match_status: "ignored" })}
                            className="p-1 rounded text-slate-400 hover:bg-slate-100" title="Ignore">
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <FileText className="h-4 w-4 text-indigo-600" />
          Bank Reconciliation
        </h3>
        <div className="flex gap-2">
          <input ref={fileRef} type="file" accept=".csv,.ofx,.qfx" className="hidden" onChange={handleFileUpload} />
          <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700 gap-1" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Upload Statement
          </Button>
        </div>
      </div>

      <Card className="border-dashed border-2 border-slate-200 rounded-xl bg-slate-50/50">
        <CardContent className="p-6 text-center">
          <Upload className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          <p className="text-sm text-slate-500 mb-1">Drag & drop or click &quot;Upload Statement&quot;</p>
          <p className="text-xs text-slate-400">Supported formats: CSV, OFX, QFX</p>
          <p className="text-xs text-slate-400 mt-1">The system will auto-match transactions with your payment records</p>
        </CardContent>
      </Card>

      {loading ? (
        <div className="py-12 text-center text-slate-400 text-sm">Loading statements…</div>
      ) : statements.length === 0 ? (
        <div className="py-8 text-center text-slate-400 text-sm">
          <FileText className="h-8 w-8 mx-auto mb-2 opacity-25" />
          No bank statements imported yet
        </div>
      ) : (
        <div className="space-y-2">
          {statements.map((s) => (
            <Card key={s.id} className="border-slate-200/80 rounded-xl hover:border-indigo-200 transition-colors">
              <CardContent className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <FileText className="h-5 w-5 text-slate-400" />
                  <div>
                    <div className="text-sm font-medium text-slate-800">{s.file_name}</div>
                    <div className="text-xs text-slate-400">
                      {s.bank_name && `${s.bank_name} · `}
                      {s.period_from && s.period_to && `${s.period_from} — ${s.period_to} · `}
                      {s.total_transactions} txns · {format(new Date(s.created_at), "dd MMM yyyy HH:mm")}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right text-xs space-y-0.5">
                    <div className="text-green-600">{s.matched_count} matched</div>
                    {s.unmatched_count > 0 && <div className="text-red-500">{s.unmatched_count} unmatched</div>}
                  </div>
                  <Badge className={cn("text-xs", s.status === "completed" ? "bg-green-100 text-green-700" : s.status === "failed" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700")}>
                    {s.status.replace("_", " ")}
                  </Badge>
                  <Button variant="outline" size="sm" className="rounded-lg h-8" onClick={() => openStatement(s.id)} disabled={loadingDetail}>
                    <Eye className="h-3.5 w-3.5 mr-1" /> Review
                  </Button>
                  <button onClick={() => deleteStatement(s.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
