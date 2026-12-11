import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";

// Static readiness check for the emulator instrumentation path. It cannot boot
// an AVD, so it proves the workflow and runner script contain every guard the
// real run needs. A green run here is not an instrumentation result.
const workflow = await readFile(new URL("../.github/workflows/capability-ci.yml", import.meta.url), "utf8");
const runner = await readFile(new URL("../.github/scripts/run-emulator-tests.sh", import.meta.url), "utf8");

const jobStart = workflow.indexOf("\n  android-emulator:");
assert.ok(jobStart > 0, "The workflow must define an android-emulator job");
const job = workflow.slice(jobStart);

assert.match(workflow, /workflow_dispatch:/, "The workflow must allow a manual run");
assert.match(job, /reactivecircus\/android-emulator-runner@v2/, "The emulator job must use the emulator runner action");
assert.match(job, /api-level: 35/, "The emulator job must pin an API level");
assert.match(job, /arch: x86_64/, "The emulator job must pin an architecture");
assert.match(job, /disable-animations: true/, "Animations must be disabled for stable UI tests");
assert.match(job, /script: bash \.github\/scripts\/run-emulator-tests\.sh/, "The job must use the checked-in runner script");
assert.match(job, /QUANTUM-AI-PR-instrumentation-reports/, "Instrumentation reports must be uploaded");
assert.match(job, /QUANTUM-AI-PR-emulator-diagnostics/, "Emulator diagnostics must be uploaded");
assert.match(job, /if: always\(\)/, "Reports and diagnostics must upload after a failure too");
assert.match(job, /\/dev\/kvm/, "The job must fail early when KVM is unavailable");
assert.match(job, /agent-e2e-backend\.log/, "The job must start the authenticated Agent backend for E2E");

assert.match(runner, /sys\.boot_completed/, "The runner must wait for a completed boot");
assert.match(runner, /for attempt in 1 2 3/, "The runner must retry a flaky instrumentation run");
assert.match(runner, /settings put global/, "The runner must disable animations on the device");
assert.match(runner, /wm dismiss-keyguard/, "The runner must dismiss the keyguard before tests");
assert.match(runner, /tests_run/, "The runner must count executed tests");
assert.match(runner, /no test results/, "The runner must fail a zero-test run");
assert.match(runner, /logcat -d/, "The runner must capture logcat on failure");

const testDir = new URL("../app/src/androidTest/java/com/bittupandit/astraquantumai/", import.meta.url);
const tests = (await readdir(testDir)).filter(name => name.endsWith("Test.kt")).sort();
assert.ok(tests.length >= 3, "At least three instrumentation test classes must exist");
const joined = (await Promise.all(tests.map(name => readFile(new URL(name, testDir), "utf8")))).join("\n");
assert.match(joined, /MainActivity/, "An instrumentation test must drive MainActivity");
assert.match(joined, /securePreferences/, "An instrumentation test must cover the encrypted preference path");
assert.match(joined, /createDocument|MediaStore|PdfOcrExtractor/, "An instrumentation test must cover the PDF path");

console.log("PASS Emulator CI readiness: pinned API/arch, KVM guard, boot wait, retries, zero-test guard, logcat and report uploads.");
console.log("PASS Instrumentation sources: " + tests.length + " test classes (" + tests.join(", ") + ").");
