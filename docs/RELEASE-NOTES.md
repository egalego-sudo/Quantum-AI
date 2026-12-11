# QUANTUM AI release notes — 2.5.6 (versionCode 256)

**Creator by Bittu Pandit**

## Package

| Item | Value |
|---|---|
| Package ID | `com.bittupandit.astraquantumai` |
| versionName | 2.5.6 |
| versionCode | 256 |
| Min SDK | 24 |
| Target SDK | 35 |
| Build type | release |
| Signed | **No** (unsigned release APK) |
| File | `QUANTUM-AI-2.5.6-unsigned.apk` |
| SHA-256 | `a16ef6dc24f21e9684cd16840419d11c02c914a4cadb7e9be43e5c9e7c0770cf` |
| Size | 104,133,230 bytes |
| Source commit | `5c3ed1381ade587313d51c1eb81c4629ae4f0191` |

The debug APK is a separate artifact. It is signed with the Android debug key
and is not a release build.

## What is in this build

- Modular Android entry point (activity, security helpers, screens, backend
  client and science lab in separate files).
- Per-route shared rate limiting with a Supabase path and an offline-testable
  RPC client.
- Private API token migration and rotation.
- Testable Groq and IBM Quantum provider paths.
- Selectable voice input and speech output language.
- Signed-update verification, signing continuity check and release gate.
- Device QA kit and emulator CI guards.

## Installation

An unsigned APK does not install. Use one of these paths:

1. **Signed release (production):** add the three CI secrets, run the Android
   build workflow with `build_signed_apk=true`, then install the signed
   artifact. Follow `docs/PRODUCTION-SIGNING-RUNBOOK.md`.
2. **Debug build for testing:** install `app-debug.apk`. It uses the debug key,
   so it cannot update a release-signed install.

## Update verification

1. Compare the APK SHA-256 with the published value.
2. `apksigner verify --print-certs <apk>` must show the production fingerprint
   recorded in the release notes.
3. `aapt dump badging <apk>` must show `com.bittupandit.astraquantumai` and a
   versionCode higher than the installed build.
4. Install over the existing app. `INSTALL_FAILED_UPDATE_INCOMPATIBLE` means the
   certificate changed. Stop and keep the installed app.

## Known limitations

- This artifact is unsigned and has not been installed on a device.
- Live Supabase, live Groq/IBM calls and emulator instrumentation were not run
  in this working copy.
- OCR, voice and update install behavior depend on the device.
