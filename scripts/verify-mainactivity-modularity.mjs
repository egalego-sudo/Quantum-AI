import { readFile, stat } from "node:fs/promises";
import assert from "node:assert/strict";

// Guards the modular layout of the Android entry point. The activity used to
// hold every screen, backend call and preference helper in one 1,859-line file.
// This check fails if that regresses, so the split cannot silently undo itself.
const root = new URL("../app/src/main/java/com/bittupandit/astraquantumai/", import.meta.url);

const MODULES = {
  "MainActivity.kt": { maxLines: 320, mustContain: ["class MainActivity : FragmentActivity()"] },
  "SecuritySupport.kt": { maxLines: 200, mustContain: ["internal fun securePreferences", "internal object AgentE2ETestConfig", "internal fun SecurityGate"] },
  "AstraAppScreen.kt": { maxLines: 1400, mustContain: ["internal fun AstraApp(", "internal fun ColumnScope.SimplePage"] },
  "AstraBackendClient.kt": { maxLines: 400, mustContain: ["internal fun askBackend", "internal fun isTrustedBackend", "internal fun executeConfirmedAgentAction"] },
  "ScienceLabScreen.kt": { maxLines: 300, mustContain: ["internal fun ScienceLabScreen()"] }
};

for (const [file, rule] of Object.entries(MODULES)) {
  const path = new URL(file, root);
  const info = await stat(path);
  assert.ok(info.isFile(), file + " must exist");
  const source = await readFile(path, "utf8");
  const lines = source.split("\n").length;
  assert.ok(lines <= rule.maxLines, file + " grew to " + lines + " lines; the limit is " + rule.maxLines);
  for (const needle of rule.mustContain) {
    assert.ok(source.includes(needle), file + " must still declare: " + needle);
  }
  console.log("PASS " + file + ": " + lines + " lines (limit " + rule.maxLines + ")");
}

const activity = await readFile(new URL("MainActivity.kt", root), "utf8");
assert.match(activity, /setContent\s*\{/, "MainActivity must still set the Compose content");
assert.match(activity, /authenticateDevice\(\)/, "MainActivity must still guard access with device authentication");

console.log("PASS MainActivity modularity: activity entry point is separate from screens, backend client and science lab.");
