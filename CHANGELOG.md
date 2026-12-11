# Changelog

All notable changes to QUANTUM AI. **Creator by Bittu Pandit.**

## Unreleased — System Knowledge module

### Added
- Read-only System Registry for app identity, current chat model, backend state,
  offline AI, memory, storage, modules and tools.
- Six-state runtime classification (`ACTIVE`, `INACTIVE`, `NOT_CONFIGURED`,
  `ERROR`, `NOT_TESTED`, `CODE_ONLY`). Code presence alone is never reported as
  active.
- Hindi and English self-knowledge answers from the registry, with verified,
  unverified, unavailable and limit sections kept separate.
- Separate current-chat and complete-app scopes.
- Secret-free registry block for model requests and an authenticated
  `GET /v1/system` server report.
- Read-only **System** screen with manual refresh.
- Focused Android unit tests and backend report/route tests.

### Unchanged
- Package ID, ASTRA branding rules, Groq integration, secure preferences and
  app-lock behaviour.

## Unreleased — release-readiness repairs

### Fixed
- The Android release workflow separates a signed APK build from release
  publication. A build-only run no longer fails on missing delta metadata.
  Publishing requires `build_signed_apk=true`, all signing secrets and a
  verified signed artifact.
- Signing continuity now fails closed. A missing GitHub CLI, an unreadable
  release list, a failed download, a missing or unsigned previous APK and a
  package-ID change all stop the release. A genuine first release takes an
  explicit, documented path.
- A malformed `APP_ACCESS_TOKEN_EXPIRES_AT` value disables the legacy token
  instead of keeping it active forever.
- Forwarded client IPs are trusted only from configured trusted proxies. A
  spoofed `cf-connecting-ip` or `x-forwarded-for` header cannot bypass a
  per-IP rate limit.
- A failed shared rate-limit store logs one warning and reports degraded
  protection; it does not claim a shared limit while the local fallback runs.

### Changed
- Backend tests cover invalid expiry, spoofed headers, proxy configuration,
  storage failure and unchanged legitimate clients.
- Signing tests cover missing `gh`, failed download, missing APK, invalid APK,
  certificate mismatch and first-release-flag abuse (15 cases). The
  first-release flag cannot skip a release that `gh` can see.
- Documentation records PR #96, 33 pushed commits, three successful workflows
  and 8 passing emulator instrumentation tests.

### Compatibility
- Internal identifiers stay for update safety: package ID
  `com.bittupandit.astraquantumai`, `ASTRA_*` secret names, `astra-build-*`
  tags and the `ASTRA-QUANTUM-AI.apk` asset name. They are documented in
  `docs/PRODUCTION-SIGNING-RUNBOOK.md`.

## Audit hardening (versionCode 256, versionName 2.5.6)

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
