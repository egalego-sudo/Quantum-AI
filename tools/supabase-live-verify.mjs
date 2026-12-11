#!/usr/bin/env node
// Independent live verification for the QUANTUM AI shared rate limit.
// It reads the documented environment variables, prints no secret, and only
// contacts Supabase when --live is given.
//
//   node tools/supabase-live-verify.mjs
//   node tools/supabase-live-verify.mjs --live
//
// Exit 0: live test passed. Exit 3: missing or invalid configuration.
// Exit 1: the live test ran and failed.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const live = process.argv.includes("--live");
const findings = [];
const add = (level, text) => findings.push({ level, text });

const env = process.env;
const mode = (env.RATE_LIMIT_STORE || "").trim();
const url = (env.SUPABASE_URL || "").trim();
const key = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

if (mode === "supabase") add("PASS", "RATE_LIMIT_STORE=supabase");
else add("BLOCKED", "RATE_LIMIT_STORE is not supabase");

if (/^https:\/\/[A-Za-z0-9.-]+\.supabase\.co\/?$/.test(url)) add("PASS", "SUPABASE_URL has the project URL shape");
else if (!url) add("BLOCKED", "SUPABASE_URL is not set");
else add("FAIL", "SUPABASE_URL is not an https://<project>.supabase.co URL");

function jwtRole(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return "";
  const padded = parts[1].replace(/-/g, "+").replace(/_/g, "/") + "===".slice((parts[1].length + 3) % 4);
  try {
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8")).role || "";
  } catch {
    return "";
  }
}

if (!key) add("BLOCKED", "SUPABASE_SERVICE_ROLE_KEY is not set");
else {
  const role = jwtRole(key);
  if (role === "service_role") add("PASS", "the key role claim is service_role");
  else if (role) add("FAIL", "the key role claim is '" + role + "', not service_role");
  else add("FAIL", "the key has no readable role claim");
}

const migration = await readFile(join(root, "backend/migrations/002_api_rate_limits.sql"), "utf8").catch(() => "");
if (migration.includes("quantum_rate_limit_hit")) add("PASS", "migration 002 defines the RPC");
else add("FAIL", "migration 002 is missing the RPC");

const blockers = findings.filter(f => f.level !== "PASS");
for (const f of findings) console.log(f.level.padEnd(8) + f.text);
console.log("-----");

if (blockers.length) {
  console.log("Live Supabase verification is BLOCKED: " + blockers.length + " item(s).");
  console.log("Needed: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (service_role) and RATE_LIMIT_STORE=supabase.");
  console.log("The migration must be applied to the project first.");
  process.exit(3);
}
if (!live) {
  console.log("PASS  Configuration is valid. No live call was made.");
  console.log("Run again with --live to execute the two-instance integration test.");
  process.exit(0);
}

console.log("Running the live two-instance test...");
const child = spawn(process.execPath, ["--test", join(root, "backend/rate-limit-supabase.integration.test.js")], {
  cwd: join(root, "backend"),
  env: { ...env, RUN_SUPABASE_INTEGRATION: "1" },
  stdio: "inherit"
});
child.on("exit", code => {
  if (code === 0) {
    console.log("PASS  Live Supabase shared limit verified against the configured project.");
    process.exit(0);
  }
  console.log("FAIL  The live Supabase test failed. See the output above.");
  process.exit(1);
});
