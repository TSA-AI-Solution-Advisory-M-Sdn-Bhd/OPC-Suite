#!/usr/bin/env node
/**
 * Create an OPC Suite login. There is no public sign-up page, so this is how
 * whoever runs the installation adds accounts.
 *
 *   npm run user:create -- <email> [full name]
 *
 * The password is read from the OPC_NEW_USER_PASSWORD environment variable,
 * or generated and printed once if it is not set. The account is created
 * already confirmed, so the user can sign in straight away; on first sign-in
 * they go through onboarding.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, from the
 * environment or from .env.local.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Minimal .env.local loader; real environment variables win.
const envFile = path.join(ROOT, ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
}

const [email, ...nameParts] = process.argv.slice(2);
if (!email || !email.includes("@")) {
  console.error("Usage: npm run user:create -- <email> [full name]");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (env or .env.local).");
  process.exit(1);
}

const fullName = nameParts.join(" ").trim() || email.split("@")[0];
const providedPassword = process.env.OPC_NEW_USER_PASSWORD;
const password = providedPassword || crypto.randomBytes(12).toString("base64url");

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});

if (error) {
  console.error(`Could not create ${email}: ${error.message}`);
  process.exit(1);
}

console.log(`Created ${data.user.email} (${data.user.id}).`);
if (!providedPassword) {
  console.log(`Temporary password: ${password}`);
  console.log("Ask the user to change it in Settings → Profile after signing in.");
}
