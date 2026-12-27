import pg from "pg";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

/**
 * Minimal .env.local loader so `node scripts/run-migrations.mjs` just works
 * without pulling in a dependency. Real env vars always win.
 */
function loadEnvLocal() {
  const file = path.join(ROOT, ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    let value = m[2].trim().replace(/^["']|["']$/g, "");
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
loadEnvLocal();

const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");

// Nothing runs unless you ask. The old default applied only
// 041_create_confirmed_user_rpc.sql, which is not a full schema.
// Preferred path for a fresh database is `npx supabase db push`, which
// records history. This script is the fallback and does not record which
// files already ran — back up before using it on a database that has data.
const args = process.argv.slice(2);
const runAll = args.includes("--all") || process.env.MIGRATIONS === "all";
const migrations = runAll
  ? fs.readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith(".sql")).sort()
  : (process.env.MIGRATIONS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

if (migrations.length === 0) {
  console.error(
    "No migrations selected.\n" +
      "Preferred for a fresh database (tracks what already ran):\n" +
      "  npx supabase link && npx supabase db push\n\n" +
      "Fallback — every file under supabase/migrations, in filename order:\n" +
      "  node scripts/run-migrations.mjs --all\n\n" +
      "Or a subset:\n" +
      "  MIGRATIONS=001_initial_schema.sql,002_products.sql node scripts/run-migrations.mjs\n\n" +
      "Back up the database first if it already has data."
  );
  process.exit(1);
}

// Connection details come from the environment — never hardcode them in the
// repo. Use the session pooler host from Supabase Dashboard → Connect: the
// direct db.<ref>.supabase.co host is IPv6-only and unreachable on many
// networks.
const PROJECT_REF = process.env.SUPABASE_PROJECT_REF;
const HOST = process.env.SUPABASE_DB_HOST;
const USER = process.env.SUPABASE_DB_USER ?? (PROJECT_REF ? `postgres.${PROJECT_REF}` : undefined);
const PASSWORD = process.env.SUPABASE_DB_PASSWORD;
const DATABASE = process.env.SUPABASE_DB_NAME ?? "postgres";

const missing = [
  !HOST && "SUPABASE_DB_HOST",
  !USER && "SUPABASE_PROJECT_REF (or SUPABASE_DB_USER)",
  !PASSWORD && "SUPABASE_DB_PASSWORD",
].filter(Boolean);

if (missing.length > 0) {
  console.error(
    `Missing ${missing.join(", ")}.\n` +
      "Add them to .env.local (gitignored) or export them before running.\n" +
      "All three are in Supabase Dashboard → Connect → Session pooler, e.g.:\n" +
      "  SUPABASE_PROJECT_REF=abcdefghijklmnopqrst\n" +
      "  SUPABASE_DB_HOST=aws-0-<region>.pooler.supabase.com\n" +
      "  SUPABASE_DB_PASSWORD=…"
  );
  process.exit(1);
}

const pool = new pg.Pool({
  host: HOST,
  port: Number(process.env.SUPABASE_DB_PORT ?? 5432),
  user: USER,
  password: PASSWORD,
  database: DATABASE,
  ssl: { rejectUnauthorized: false },
});

let hadFailure = false;

function splitSQL(sql) {
  const statements = [];
  let i = 0;
  const len = sql.length;
  let buf = "";
  let inFunction = false;
  let dollarDepth = 0;

  while (i < len) {
    const ch = sql[i];
    buf += ch;

    if (!inFunction && /CREATE\s+(OR\s+REPLACE\s+)?FUNCTION/i.test(buf.slice(-50))) {
      inFunction = true;
    }

    if (ch === "$" && sql[i + 1] === "$") {
      if (inFunction) {
        dollarDepth++;
        buf += "$";
        i += 2;
        while (i < len && sql[i] !== "$") {
          buf += sql[i];
          i++;
        }
        if (i < len && sql[i] === "$") {
          buf += "$";
          i++;
        }
        continue;
      }
    }

    if (inFunction && dollarDepth > 0 && ch === ";" && buf.trimEnd().endsWith("$$;")) {
      inFunction = false;
      dollarDepth = 0;
      const stmt = buf.trim();
      if (stmt.length > 0) statements.push(stmt);
      buf = "";
      i++;
      continue;
    }

    if (ch === ";" && !inFunction) {
      const stmt = buf.trim();
      if (stmt.length > 0 && !stmt.startsWith("--")) statements.push(stmt);
      buf = "";
    }

    i++;
  }

  const rem = buf.trim();
  if (rem.length > 0 && !rem.startsWith("--")) statements.push(rem);
  return statements;
}

async function runMigration(filename) {
  const filePath = path.join(MIGRATIONS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    console.error(`  ✗ not found: ${filename}`);
    return;
  }
  const sql = fs.readFileSync(filePath, "utf8");
  console.log(`\n▶ Running ${filename}...`);

  const statements = splitSQL(sql);
  const client = await pool.connect();
  try {
    for (const stmt of statements) {
      if (stmt.length < 5) continue;
      try {
        await client.query(stmt);
        console.log(`  ✓ ${stmt.split("\n")[0].substring(0, 80)}`);
      } catch (e) {
        if (e.message.includes("already exists") || e.message.includes("duplicate")) {
          console.log(`  ⏭ ${stmt.split("\n")[0].substring(0, 60)} (already exists)`);
        } else {
          hadFailure = true;
          console.error(`  ✗ FAILED: ${e.message.substring(0, 120)}`);
          console.error(`     STMT: ${stmt.substring(0, 100)}...`);
        }
      }
    }
  } finally {
    client.release();
  }
}

async function main() {
  console.log("Supabase Migration Runner");
  console.log("=========================");
  console.log(`target: ${HOST} as ${USER}`);
  for (const m of migrations) await runMigration(m);
  await pool.end();
  if (hadFailure) {
    console.error("\n✗ Finished with errors");
    process.exit(1);
  }
  console.log("\n✓ Done");
}

main().catch((e) => {
  console.error("FATAL:", e.message);
  pool.end();
  process.exit(1);
});
