#!/usr/bin/env node
// scripts/audit-responsive.mjs
//
// Flag likely mobile-responsive violations across the React codebase.
// Run via `npm run audit:responsive` (see package.json).
//
// Detects:
//   - Fixed pixel widths without sm:+ override (`w-[600px]`, etc.)
//   - Multi-column grids that don't start single-column on mobile
//   - Tables with ≥ 5 columns (likely should use <ResponsiveTable>)
//   - Large headings without breakpoint scaling
//   - `h-screen` instead of `h-[100dvh]`
//   - Direct shadcn <Dialog> usage (suggest ResponsiveDialog)
//
// Output: GitHub-flavoured markdown table. Exit code 1 if violations found
// in --strict mode, 0 otherwise (advisory by default).

import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const STRICT = process.argv.includes("--strict");

const TARGET_DIRS = ["app", "components", "modules", "hooks"];
const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", ".git", "test-results", "playwright-report"]);
const EXTS = new Set([".tsx", ".jsx"]);

// Files we know are intentionally desktop-only or are the responsive primitives themselves.
const IGNORED_FILES = new Set([
  "components/ui/responsive-dialog.tsx",
  "components/ui/dialog.tsx",
  "components/ui/alert-dialog.tsx",
  "components/dashboard/BottomTabBar.tsx",
  "components/dashboard/MobileSearchSheet.tsx",
  "components/dashboard/InstallPwaBanner.tsx",
]);

/** @type {Array<{file:string, line:number, rule:string, snippet:string}>} */
const findings = [];

function pushFinding(file, lineIdx, lines, rule) {
  const snippet = lines[lineIdx].trim().slice(0, 100);
  findings.push({ file, line: lineIdx + 1, rule, snippet });
}

async function* walk(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(p);
    } else if (EXTS.has(p.slice(p.lastIndexOf(".")))) {
      yield p;
    }
  }
}

const RULES = [
  {
    id: "fixed-width-no-cap",
    description: "fixed px width without max-w-full or sm:+ override",
    test: (line) => {
      // `w-[600px]` etc, ignoring `max-w-[Npx]`, `sm:w-[Npx]`, `w-full`
      const m = line.match(/(?<!max-)(?<!sm:|md:|lg:|xl:)w-\[(\d+)px\]/);
      if (!m) return false;
      const px = Number(m[1]);
      if (px < 380) return false; // tiny widths are fine
      if (/max-w-full/.test(line) || /sm:w-\[/.test(line) || /md:w-\[/.test(line)) return false;
      return true;
    },
  },
  {
    id: "grid-no-mobile-base",
    description: "grid-cols-N (N≥2) without grid-cols-1 baseline",
    test: (line) => {
      const m = line.match(/\bgrid-cols-([2-9]|1[0-2])\b/);
      if (!m) return false;
      // If the same className string already has grid-cols-1 (with no breakpoint prefix)
      // OR uses a breakpoint prefix like `sm:grid-cols-2`, treat as safe.
      if (/\bgrid-cols-1\b/.test(line)) return false;
      // Allow lines where ALL grid-cols-N have a breakpoint prefix
      const matches = line.match(/\b[a-z]{2,3}:grid-cols-([2-9]|1[0-2])\b|\bgrid-cols-([2-9]|1[0-2])\b/g) ?? [];
      const unprefixed = matches.filter((m) => !/^[a-z]{2,3}:/.test(m));
      return unprefixed.length > 0;
    },
  },
  {
    id: "h-screen",
    description: "h-screen — prefer h-[100dvh] for iOS toolbar safety",
    test: (line) => /(^|[^-])\bh-screen\b/.test(line) && !/h-\[100dvh\]/.test(line),
  },
  {
    id: "big-heading-no-bp",
    description: "text-{3,4,5,6}xl without breakpoint modifier",
    test: (line) => {
      const m = line.match(/\btext-(3xl|4xl|5xl|6xl)\b/);
      if (!m) return false;
      // Safe if any breakpoint prefix is also present
      if (/\b(sm|md|lg|xl):text-(3xl|4xl|5xl|6xl|xl|2xl|lg|base)\b/.test(line)) return false;
      return true;
    },
  },
  {
    id: "raw-dialog",
    description: "Imports DialogContent — prefer <ResponsiveDialog>",
    test: (line) =>
      /from\s+["']@\/components\/ui\/dialog["']/.test(line) &&
      /DialogContent/.test(line),
  },
];

// Whole-file checks (run once per file rather than per line)
async function fileLevelChecks(file, content) {
  // Count `<th>` occurrences (rough proxy for big tables)
  const thMatches = content.match(/<th\b/g);
  if (thMatches && thMatches.length >= 5) {
    // ResponsiveTable doesn't render <th> directly here (it uses ResponsiveTable),
    // and the file isn't already migrated. Suggest it.
    if (!/ResponsiveTable/.test(content)) {
      const firstTh = content.split("\n").findIndex((l) => /<th\b/.test(l));
      findings.push({
        file,
        line: firstTh + 1,
        rule: "big-table",
        snippet: `Table has ~${thMatches.length} columns — consider <ResponsiveTable>`,
      });
    }
  }
}

async function scan(file) {
  const rel = relative(ROOT, file).split("\\").join("/");
  if (IGNORED_FILES.has(rel)) return;
  const content = await readFile(file, "utf8");
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const rule of RULES) {
      if (rule.test(line)) {
        pushFinding(rel, i, lines, rule.id);
      }
    }
  }

  await fileLevelChecks(rel, content);
}

async function main() {
  const tasks = [];
  for (const d of TARGET_DIRS) {
    for await (const f of walk(join(ROOT, d))) tasks.push(scan(f));
  }
  await Promise.all(tasks);

  // Sort: file, then line
  findings.sort((a, b) =>
    a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)
  );

  if (findings.length === 0) {
    console.log("[audit:responsive] ✓ No violations found.");
    process.exit(0);
  }

  // Group by rule for the summary
  const byRule = new Map();
  for (const f of findings) {
    if (!byRule.has(f.rule)) byRule.set(f.rule, 0);
    byRule.set(f.rule, byRule.get(f.rule) + 1);
  }

  console.log(`\n## Responsive audit — ${findings.length} finding${findings.length === 1 ? "" : "s"}\n`);
  console.log("### Summary\n");
  console.log("| Rule | Count |");
  console.log("|---|---:|");
  for (const [rule, count] of byRule) console.log(`| ${rule} | ${count} |`);

  console.log("\n### Detail\n");
  console.log("| File | Line | Rule | Snippet |");
  console.log("|---|---:|---|---|");
  for (const f of findings.slice(0, 200)) {
    const safe = (s) => s.replace(/\|/g, "\\|").replace(/`/g, "\\`");
    console.log(`| ${safe(f.file)} | ${f.line} | ${f.rule} | \`${safe(f.snippet)}\` |`);
  }
  if (findings.length > 200) {
    console.log(`\n_… ${findings.length - 200} more findings truncated._`);
  }

  if (STRICT) {
    console.error(`\n[audit:responsive] ✗ ${findings.length} violation(s) — failing in --strict mode.`);
    process.exit(1);
  } else {
    console.log(`\n[audit:responsive] ${findings.length} advisory finding(s). Run with --strict in CI to enforce.`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error("[audit:responsive] crashed:", err);
  process.exit(2);
});
