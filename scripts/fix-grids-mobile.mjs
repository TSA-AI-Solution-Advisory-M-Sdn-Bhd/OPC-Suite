#!/usr/bin/env node
// scripts/fix-grids-mobile.mjs
//
// Adds a `grid-cols-1` mobile baseline to grids that don't already have one.
// Conservative — only rewrites className attributes that:
//   1. Contain `grid grid-cols-N` (or `grid-cols-N grid`) where N ≥ 2
//   2. Have NO `grid-cols-1` token (with no breakpoint prefix)
//   3. Have NO breakpoint prefix on the unprefixed grid-cols-N (i.e. it
//      actually fires at the smallest breakpoint).
//
// Transformation: `grid-cols-2` → `grid-cols-1 sm:grid-cols-2`. Mixed forms
// like `grid-cols-2 md:grid-cols-4` become `grid-cols-1 sm:grid-cols-2 md:grid-cols-4`.
//
// Skips dynamic className expressions where we can't safely parse the string.

import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const TARGETS = ["app", "components", "modules"];
const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", ".git"]);
const EXTS = new Set([".tsx", ".jsx"]);
const DRY = process.argv.includes("--dry");

/** @type {Array<{file:string, line:number, before:string, after:string}>} */
const changes = [];

async function* walk(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (EXTS.has(p.slice(p.lastIndexOf(".")))) yield p;
  }
}

/**
 * Rewrite a single className string (raw token list, no quotes). Returns
 * `null` when no rewrite is needed.
 *
 * Conservative rules:
 *   - Skip if a `grid-cols-1` (unprefixed) is already present — already safe.
 *   - Skip if any `sm:grid-cols-*` is present — the dev already chose what
 *     happens at the smallest Tailwind breakpoint; mixing a second sm: rule
 *     would produce duplicate utilities at the same breakpoint.
 *   - Otherwise: promote the unprefixed `grid-cols-N` to
 *     `grid-cols-1 sm:grid-cols-N` so phones stack into a single column.
 */
function rewriteClassString(cls) {
  const tokens = cls.split(/(\s+)/);

  let hasUnprefixedOne = false;
  let hasSmGridCols = false;
  /** @type {Array<{i:number, n:number}>} */
  const unprefixedTargets = [];
  /** @type {Array<{i:number, bp:string, n:number}>} */
  const prefixedTargets = [];
  let hasGridUtility = false;
  let lastGridIdx = -1;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^grid$/.test(t)) { hasGridUtility = true; lastGridIdx = i; }
    if (/^grid-cols-1$/.test(t)) hasUnprefixedOne = true;
    if (/^sm:grid-cols-\d+$/.test(t)) hasSmGridCols = true;
    const um = t.match(/^grid-cols-(\d+)$/);
    if (um && Number(um[1]) >= 2) unprefixedTargets.push({ i, n: Number(um[1]) });
    const pm = t.match(/^(sm|md|lg|xl|2xl):grid-cols-(\d+)$/);
    if (pm) prefixedTargets.push({ i, bp: pm[1], n: Number(pm[2]) });
  }

  if (hasUnprefixedOne) return null;
  if (hasSmGridCols) return null;

  // Case A: unprefixed grid-cols-N exists — promote to grid-cols-1 sm:grid-cols-N
  if (unprefixedTargets.length > 0) {
    unprefixedTargets.sort((a, b) => a.n - b.n);
    const t = unprefixedTargets[0];
    tokens[t.i] = `grid-cols-1 sm:grid-cols-${t.n}`;
    return tokens.join("");
  }

  // Case B: only breakpoint-prefixed grid-cols-* exists AND the `grid` utility
  // is present — phone has no col definition, defaults to auto track which
  // can blow past viewport on content-heavy children. Add `grid-cols-1` next
  // to the `grid` utility.
  if (hasGridUtility && prefixedTargets.length > 0) {
    tokens[lastGridIdx] = "grid grid-cols-1";
    return tokens.join("");
  }

  return null;
}

/**
 * Match any `className="…"` or `className='…'` (single line only). We don't
 * touch template literals or {} expressions — too risky to parse without TS.
 */
const CLASS_ATTR_RE = /\bclassName=("|')([^"'\n]*?)\1/g;

async function processFile(file) {
  const rel = relative(ROOT, file).split("\\").join("/");
  const src = await readFile(file, "utf8");
  let changed = false;
  const lines = src.split("\n");

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (!/\bgrid-cols-[2-9]\b/.test(line)) continue;

    const newLine = line.replace(CLASS_ATTR_RE, (_, q, body) => {
      const rewritten = rewriteClassString(body);
      if (rewritten === null) return _;
      changed = true;
      changes.push({ file: rel, line: li + 1, before: body, after: rewritten });
      return `className=${q}${rewritten}${q}`;
    });

    if (newLine !== line) lines[li] = newLine;
  }

  if (changed && !DRY) await writeFile(file, lines.join("\n"));
  return changed;
}

async function main() {
  const tasks = [];
  for (const d of TARGETS) {
    for await (const f of walk(join(ROOT, d))) tasks.push(processFile(f));
  }
  await Promise.all(tasks);

  console.log(`\n[fix-grids-mobile] ${DRY ? "DRY RUN — " : ""}${changes.length} change(s) across ${new Set(changes.map((c) => c.file)).size} file(s).\n`);
  // Top 30 changes by file
  const byFile = new Map();
  for (const c of changes) {
    if (!byFile.has(c.file)) byFile.set(c.file, []);
    byFile.get(c.file).push(c);
  }
  let printed = 0;
  for (const [file, cs] of byFile) {
    console.log(`  ${file}  (${cs.length})`);
    for (const c of cs.slice(0, 3)) {
      console.log(`    L${c.line}: ${c.before.slice(0, 90)}`);
      console.log(`         → ${c.after.slice(0, 90)}`);
      if (++printed >= 60) break;
    }
    if (printed >= 60) {
      console.log(`  … (truncated)`);
      break;
    }
  }
}

main().catch((err) => { console.error(err); process.exit(2); });
