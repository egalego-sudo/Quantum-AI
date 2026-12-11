# Changelog

All notable changes to QUANTUM AI. **Creator by Bittu Pandit.**

## Unreleased — audit hardening (versionCode 256, versionName 2.5.6)

### Changed
- Split the 1,859-line `MainActivity.kt` into four focused files:
  `SecuritySupport.kt`, `AstraAppScreen.kt`, `AstraBackendClient.kt` and
  `ScienceLabScreen.kt`. The moved code is unchanged apart from visibility.
- Rate limits are per route class (auth, expensive, task, default), so one
  traffic type cannot consume another type's quota.
- Private API token rotation and migration are covered by tests.
- IBM Quantum calls moved to an injectable module with host checks, a token
  cache and a job-id check.
- Voice input and speech output language is selectable (Hindi, English, Auto).

### Added
- Shared rate-limit store for Supabase with an offline RPC stand-in and
  multi-instance tests.
- Fake Groq provider and wire tests for success, chat-only, 401, malformed,
  oversize and network errors.
- Signing verification: signer certificate, package ID, launcher icon and
  continuity with the last published release.
- Device QA script, checklist and fake-adb test harness.
- Emulator runner guards: boot wait, animation and keyguard setup, three
  attempts, zero-test failure, logcat and report uploads.
- Readiness checks for Supabase and production signing, with tests that prove
  blocked states and reject an anon key or the Android debug certificate.
- Pull-request readiness check, modularity guard and emulator CI guard in CI.

### Known limitations
- No production certificate is available, so the release APK is unsigned.
- Live Supabase, real emulator, real phone and live provider calls are not
  verified in this working copy.
- Offline AI needs a model download; OCR quality is device-dependent.

### Release artifacts
- `release-package/QUANTUM-AI-2.5.6-unsigned.apk`
  SHA-256 `a16ef6dc24f21e9684cd16840419d11c02c914a4cadb7e9be43e5c9e7c0770cf`
  (104,133,230 bytes). Unsigned. Not production-ready.
