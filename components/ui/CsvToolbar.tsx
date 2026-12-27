"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Download, Upload, Loader2 } from "lucide-react";
import { exportToCsv, parseCsvFile, ParsedRow } from "@/lib/csv/utils";

interface CsvToolbarProps {
  /** Fetch rows for export — called when "Export CSV" is clicked */
  onExport: () => Promise<Record<string, unknown>[]>;
  exportFilename: string;
  /** If provided, an "Import CSV" button appears */
  importUrl?: string;
  /** Called after a successful import so the parent can refresh */
  onImportSuccess?: (count: number) => void;
  /** Optional: transform a parsed CSV row before sending to the API */
  transformRow?: (row: ParsedRow) => Record<string, unknown>;
}

export function CsvToolbar({
  onExport,
  exportFilename,
  importUrl,
  onImportSuccess,
  transformRow,
}: CsvToolbarProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const rows = await onExport();
      if (rows.length === 0) { toast.info("No data to export"); return; }
      exportToCsv(rows, exportFilename);
      toast.success(`${rows.length} rows exported`);
    } catch {
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !importUrl) return;
    setImporting(true);
    try {
      const parsed = await parseCsvFile(file);
      if (parsed.length === 0) { toast.error("No rows found in CSV"); return; }

      const rows = transformRow ? parsed.map(transformRow) : parsed;

      const res = await fetch(importUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error ?? "Import failed");
        return;
      }

      const result = await res.json();
      const count = result.count ?? parsed.length;
      toast.success(`${count} rows imported`);
      onImportSuccess?.(count);
    } catch {
      toast.error("Import failed — check file format");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
      {importUrl && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl gap-1.5 border-slate-200 text-slate-600 hover:text-slate-800 flex-1 sm:flex-initial"
            onClick={() => fileRef.current?.click()}
            disabled={importing}
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {importing ? "Importing…" : "Import CSV"}
          </Button>
        </>
      )}
      <Button
        size="sm"
        variant="outline"
        className="rounded-xl gap-1.5 border-slate-200 text-slate-600 hover:text-slate-800 flex-1 sm:flex-initial"
        onClick={handleExport}
        disabled={exporting}
      >
        {exporting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        {exporting ? "Exporting…" : "Export CSV"}
      </Button>
    </div>
  );
}
