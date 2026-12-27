import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });

  const text = await file.text();
  const fileName = file.name.toLowerCase();

  let transactions: { transaction_date: string; description: string; reference: string; amount: number; balance?: number }[] = [];

  if (fileName.endsWith(".csv")) {
    transactions = parseCSV(text);
  } else if (fileName.endsWith(".ofx") || fileName.endsWith(".qfx")) {
    transactions = parseOFX(text);
  } else {
    return NextResponse.json({ error: "Unsupported format. Upload CSV or OFX/QFX." }, { status: 400 });
  }

  if (transactions.length === 0) {
    return NextResponse.json({ error: "No transactions could be parsed from the file" }, { status: 400 });
  }

  return NextResponse.json({ file_name: file.name, transactions, count: transactions.length });
}

function parseCSV(text: string) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];

  const header = lines[0].toLowerCase();
  const cols = header.split(",").map((c) => c.trim().replace(/"/g, ""));

  const dateIdx = cols.findIndex((c) => /date/.test(c));
  const descIdx = cols.findIndex((c) => /desc|narr|particular|memo/.test(c));
  const amountIdx = cols.findIndex((c) => /^amount$/.test(c));
  const debitIdx = cols.findIndex((c) => /debit|withdrawal/.test(c));
  const creditIdx = cols.findIndex((c) => /credit|deposit/.test(c));
  const balIdx = cols.findIndex((c) => /balance/.test(c));
  const refIdx = cols.findIndex((c) => /ref|check|cheque/.test(c));

  if (dateIdx === -1) return [];

  return lines.slice(1).map((line) => {
    const vals = parseCSVLine(line);
    const rawDate = vals[dateIdx]?.trim();
    const date = normalizeDate(rawDate);
    if (!date) return null;

    let amount = 0;
    if (amountIdx >= 0) {
      amount = parseNumber(vals[amountIdx]);
    } else if (debitIdx >= 0 && creditIdx >= 0) {
      const dr = parseNumber(vals[debitIdx]);
      const cr = parseNumber(vals[creditIdx]);
      amount = cr > 0 ? cr : -dr;
    }

    return {
      transaction_date: date,
      description: vals[descIdx >= 0 ? descIdx : 1]?.trim().replace(/^"|"$/g, "") || "No description",
      reference: refIdx >= 0 ? vals[refIdx]?.trim().replace(/^"|"$/g, "") || "" : "",
      amount,
      balance: balIdx >= 0 ? parseNumber(vals[balIdx]) : undefined,
    };
  }).filter(Boolean) as { transaction_date: string; description: string; reference: string; amount: number; balance?: number }[];
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') { inQuotes = !inQuotes; continue; }
    if (char === "," && !inQuotes) { result.push(current); current = ""; continue; }
    current += char;
  }
  result.push(current);
  return result;
}

function parseNumber(s: string | undefined): number {
  if (!s) return 0;
  const cleaned = s.replace(/[^0-9.\-]/g, "");
  return Number(cleaned) || 0;
}

function normalizeDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const clean = raw.replace(/"/g, "").trim();

  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const slashDMY = clean.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/);
  if (slashDMY) return `${slashDMY[3]}-${slashDMY[2].padStart(2, "0")}-${slashDMY[1].padStart(2, "0")}`;

  const slashMDY = clean.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{2})$/);
  if (slashMDY) {
    const yr = Number(slashMDY[3]) > 50 ? `19${slashMDY[3]}` : `20${slashMDY[3]}`;
    return `${yr}-${slashMDY[1].padStart(2, "0")}-${slashMDY[2].padStart(2, "0")}`;
  }

  try {
    const d = new Date(clean);
    if (!isNaN(d.getTime())) return d.toISOString().split("T")[0];
  } catch { /* ignore */ }

  return null;
}

function parseOFX(text: string): { transaction_date: string; description: string; reference: string; amount: number; balance?: number }[] {
  const transactions: { transaction_date: string; description: string; reference: string; amount: number; balance?: number }[] = [];
  const stmtTrnRegex = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
  let match;

  while ((match = stmtTrnRegex.exec(text)) !== null) {
    const block = match[1];
    const getVal = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, "i"));
      return m ? m[1].trim() : "";
    };

    const rawDate = getVal("DTPOSTED");
    let date = "";
    if (rawDate.length >= 8) {
      date = `${rawDate.substring(0, 4)}-${rawDate.substring(4, 6)}-${rawDate.substring(6, 8)}`;
    }

    transactions.push({
      transaction_date: date,
      description: getVal("NAME") || getVal("MEMO") || "No description",
      reference: getVal("FITID") || getVal("CHECKNUM") || "",
      amount: parseNumber(getVal("TRNAMT")),
    });
  }

  return transactions;
}
