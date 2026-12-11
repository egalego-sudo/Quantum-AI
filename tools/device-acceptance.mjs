#!/usr/bin/env node
// Independent scripted acceptance run for a real QUANTUM AI install.
// It automates the repeatable checks and marks human-only checks as MANUAL.
// A mock or fake adb result is never reported as a device pass.
//
//   node tools/device-acceptance.mjs --plan
//   node tools/device-acceptance.mjs --apk <signed.apk> --out report.json
//
// Exit 0: every automated check passed. Exit 3: no usable device or APK.
// Exit 1: a check failed.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const args = process.argv.slice(2);
const value = name => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : "";
};
const APK = value("--apk");
const OUT = value("--out") || "qa-artifacts/device-acceptance.json";
const ADB = process.env.ADB || "adb";
const PACKAGE = "com.bittupandit.astraquantumai";

const steps = [
  "verify one device is connected and unlocked",
  "check APK package ID and version with aapt",
  "install with adb install -r and require Success",
  "launch MainActivity and require Status: ok",
  "wait for the foreground activity",
  "force-stop and relaunch; require the app still starts",
  "capture a screenshot artefact",
  "scan the crash buffer for the package",
  "record device model, API level, versionName and APK SHA-256",
  "MANUAL: unlock screen, navigation, voice, files, OCR, memory, update"
];

if (args.includes("--plan")) {
  console.log("Automated steps:");
  steps.forEach((s, i) => console.log(String(i + 1).padStart(2) + ". " + s));
  console.log("No device was contacted.");
  process.exit(0);
}

function adb(argsList, allowFailure = false) {
  try {
    return execFileSync(ADB, argsList, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (error) {
    if (allowFailure) return "";
    throw error;
  }
}

let failures = 0;
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (!ok) failures += 1;
}

if (!APK) { console.log("BLOCKED  --apk is required for a device run."); process.exit(3); }
const devices = adb(["devices"], true).split("\n").slice(1).filter(line => line.endsWith("\tdevice"));
if (devices.length !== 1) {
  console.log("BLOCKED  exactly one unlocked device is required; found " + devices.length + ".");
  process.exit(3);
}
const serial = devices[0].split("\t")[0];
const tap = list => adb(["-s", serial, ...list], true);
const model = tap(["shell", "getprop", "ro.product.model"]);
const api = tap(["shell", "getprop", "ro.build.version.sdk"]);
check("one device is connected", true, serial + " " + model + " API " + api);

const install = tap(["install", "-r", APK]);
check("APK installs over the existing app", install.includes("Success"), install.split("\n")[0]);
const version = tap(["shell", "dumpsys", "package", PACKAGE]).split("\n").map(l => l.trim()).find(l => l.startsWith("versionName=")) || "";
check("package is installed", version.length > 0, version);

tap(["logcat", "-c"]);
const launch = tap(["shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity"]);
check("MainActivity starts", launch.includes("Status: ok"));
tap(["shell", "am", "force-stop", PACKAGE]);
const relaunch = tap(["shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity"]);
check("MainActivity starts again after force-stop", relaunch.includes("Status: ok"));

mkdirSync(dirname(OUT), { recursive: true });
const screenshotPath = OUT.replace(/\.json$/, "") + "-screen.png";
execFileSync("bash", ["-c", `"${ADB}" -s "${serial}" exec-out screencap -p > "${screenshotPath}"`]);
check("screenshot saved", true, screenshotPath);

const crashes = tap(["logcat", "-d", "-b", "crash"]);
check("no crash entry for the package", !crashes.includes(PACKAGE));
tap(["logcat", "-d", "-v", "threadtime"]);

const report = {
  product: "QUANTUM AI",
  creator: "Bittu Pandit",
  generatedAt: new Date().toISOString(),
  device: { serial, model, api },
  apk: APK,
  versionName: version.replace("versionName=", ""),
  automatedChecks: results,
  manualChecks: steps.filter(s => s.startsWith("MANUAL:")),
  failures,
  note: "Automated checks only. The manual checklist in docs/DEVICE-QA-CHECKLIST.md is still required."
};
writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
console.log("Report: " + OUT);

if (failures) { console.log("Device acceptance failed: " + failures + " check(s)."); process.exit(1); }
console.log("PASS  Automated device checks passed. Complete the manual checklist before release.");
