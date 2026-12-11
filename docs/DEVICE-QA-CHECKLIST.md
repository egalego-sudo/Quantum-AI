# QUANTUM AI device acceptance checklist

Use this checklist on a real Android device (API 24 or newer). Automated CI covers JVM tests, lint and emulator instrumentation. This checklist covers device-only behaviour such as speech services, file pickers and the installer.

Record for every run:

- Device model and Android version
- Build type (debug or signed release) and APK SHA-256
- Installed `versionName` and `versionCode`
- `apksigner verify --print-certs <apk>` signer certificate SHA-256
- Tester and date

`./scripts/device-qa-smoke.sh` writes the APK SHA-256, APK version, installed
version, device model and Android API level to `qa-artifacts/smoke-report.txt`.
For a release build, copy the signer fingerprint from `apksigner` into the same
report. A debug build signs with the debug key and never counts as release
evidence.

## 0. Preparation

1. Build or download the APK and record `sha256sum <apk>`.
2. Enable Developer options and USB debugging. Run `adb devices` and confirm one device.
3. Run `./scripts/device-qa-smoke.sh <apk>`. It installs the app, launches it, checks for crashes and saves a screenshot and logcat to `qa-artifacts/`.
4. Set the backend `APP_ACCESS_TOKENS` value in **Settings → Private API Access Token**, then tap **AI सर्वर कनेक्शन जाँचें** and expect a success message.

## 1. Fresh installation

- Uninstall any previous build: `adb uninstall com.bittupandit.astraquantumai`.
- Install the APK. Expected: the launcher shows the white Q with the gold orbit, labelled **Quantum AI**.
- Open the app. Expected: security prompt appears first because App Lock defaults to on.
- Unlock with the device PIN or fingerprint. Expected: Home screen shows **Creator by Bittu Pandit**.

## 2. Existing installation update

- With the previous build installed, install the new APK with `adb install -r <apk>`.
- Expected: install succeeds without an "App not installed" error and app data is unchanged.
- Open the app and confirm chat history, Memory, Projects and the saved token are still present.
- For a signed release, expected: `apksigner verify --print-certs <apk>` shows the same certificate as the installed app.

## 3. Launch and navigation

- Scroll the top navigation through all 20 items.
- Open each page and return to Home.
- Expected: no crash, no blank screen, and the page title changes correctly.

## 4. Hindi and English voice

- Settings → **Voice भाषा** → **हिंदी**. Tap the microphone in AI Chat and speak a Hindi sentence. Expected: Hindi text fills the prompt and the reply is read in Hindi.
- Switch to **English**, repeat in English. Expected: English recognition and English speech output.
- Switch to **Auto** on an English device. Expected: English is selected; a Hindi or Marathi device selects Hindi.
- If the device has no speech engine, expected: a clear message appears and the app does not crash.

## 5. Chat and conversation restoration

- Send a short question. Expected: a reply appears with copy and listen controls.
- Force-stop the app (`adb shell am force-stop com.bittupandit.astraquantumai`) and reopen it.
- Expected: the same messages return in the same order.
- Turn airplane mode on and send a message. Expected: a readable network error, no crash. Turn airplane mode off and resend. Expected: a normal reply.

## 6. Private Memory

- Memory screen: enable the opt-in switch, save a note, then reopen the app.
- Expected: the note persists, the switch stays on, and the delete control removes it.
- Expected: with the switch off, the note is not included in the next chat request.

## 7. Projects

- Projects: save a note. Force-stop and reopen.
- Expected: the note is still listed. Delete-all clears it.

## 8. App Lock

- Settings: turn App Lock on, background the app, reopen.
- Expected: the unlock screen appears. Wrong biometric fails safely; correct unlock enters the app.
- Turn App Lock off. Expected: the app opens directly and encrypted storage stays active.

## 9. PDF and image analysis

- Attach a JPEG photo and send. Expected: the vision reply describes the image.
- Attach a text PDF. Expected: extracted text is analysed.
- Attach a scanned PDF. Expected: on-device OCR runs (60 pages / 80,000 characters limit) and the result is labelled as OCR-based.
- Attach a 10 MB+ file. Expected: a clear size-limit message, no crash.
- Revoke storage access mid-flow. Expected: a readable error.

## 10. Offline AI

- Offline AI screen: start the model download on Wi-Fi. Expected: progress advances and the status changes to ready.
- Turn on airplane mode and ask a question. Expected: the on-device model answers, or a clear "not installed" message appears.
- Kill the app during download and reopen. Expected: no corrupted state; the download can restart.

## 11. Update checking

- Updates screen: tap the check action. Expected: either "no newer update" or a validated update offer.
- If an offer appears, confirm the download completes and Android shows the install prompt. Do not install unless the certificate matches.
- Point the device at no network and check again. Expected: a clear error.

## 12. Permissions and files

- Deny microphone permission, then tap the mic. Expected: a readable message and no crash.
- Deny the unknown-source install permission, then start an update install. Expected: Android settings explain the block.
- Confirm the app asks for no unexpected permission. Expected set: INTERNET, RECORD_AUDIO, REQUEST_INSTALL_PACKAGES.

## 13. Release APK verification (before install)

Run these on the APK file first. A debug build signs with the debug key and is
not release evidence.

```bash
sha256sum QUANTUM-AI-release.apk
apksigner verify --print-certs QUANTUM-AI-release.apk
aapt dump badging QUANTUM-AI-release.apk | head -n 1
```

- Expected package: `com.bittupandit.astraquantumai`.
- Expected signer SHA-256: the production fingerprint recorded in the release
  notes. It must not be the Android debug certificate.
- Expected versionCode: higher than the installed build.

Then install over the existing app and confirm acceptance:

```bash
adb install -r QUANTUM-AI-release.apk
adb shell dumpsys package com.bittupandit.astraquantumai | grep -E 'versionName|versionCode'
```

- Expected: install succeeds without `INSTALL_FAILED_UPDATE_INCOMPATIBLE`.
- Expected: app data is unchanged and the app starts.
- If the signer differs from the installed app, stop. Do not uninstall; record
  the certificate mismatch as a failed continuity check.

## Sign-off

| Area | Result | Notes |
|---|---|---|
| Fresh install | | |
| Update over existing | | |
| Navigation | | |
| Voice (Hindi, English, Auto) | | |
| Chat restore | | |
| Memory | | |
| Projects | | |
| App Lock | | |
| PDF and image | | |
| Offline AI | | |
| Update check | | |
| Permissions | | |
| Release APK signature and version | | |
| Update over installed release | | |

A release is device-accepted only when every row is PASS and the APK SHA-256 and signing certificate are recorded.
