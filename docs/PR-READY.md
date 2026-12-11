# Pull request — ready to open

**Base:** `main`  **Head:** `fix/audit-critical-repairs`  **Commits:** 33
**Pull request:** #96 (Draft) — https://github.com/egalego-sudo/Quantum-AI/pull/96

The branch is pushed and the three GitHub workflows pass for commit
`3164bf2`. The final commit after it changes documentation and one signing
continuity guard only. The pull request stays Draft until every
release-critical check is verified.

## Title

QUANTUM AI: Complete Repository Audit and Critical Repairs

## Description

This branch closes the local audit findings for QUANTUM AI and prepares the
release path. It adds no new runtime dependency and does not change the
application ID.

### What changed

- **Android structure:** `MainActivity.kt` is 230 lines. Security helpers,
  screens, the backend client and the science lab are separate files. Moved
  code is unchanged apart from visibility.
- **Rate limits:** per-route classes; optional Supabase shared store; a local
  RPC stand-in proves the wire format, the shared quota and the fallback.
- **Providers:** Groq wire behavior and the IBM Quantum connector are testable
  with fake servers; token migration and rotation are covered.
- **Signing:** verify signer certificate, package ID, launcher icon and
  continuity with the last published release. Readiness check rejects the
  Android debug certificate and prints the real fingerprint.
- **Device and emulator:** device QA kit and checklist; emulator job fails on
  missing KVM, a boot timeout and a zero-test run; reports and logcat upload.
- **CI guards:** release gate, navigation, modularity, emulator CI, PR
  readiness and readiness-script tests.

### Test evidence

| Suite | Result |
|---|---|
| Backend | 326 tests: 325 pass, 1 skip (live Supabase), 0 fail |
| Android unit | 113 pass |
| Foundation Model (Python) | NOT RUN: pytest is not installed in this workspace |
| Website | 22 pass |
| Lint | 0 error |
| Debug / release / androidTest builds | success |
| Signing self-test | 15/15 with throwaway keys |
| Device QA harness | 8 checks with fake adb |
| Readiness scripts | 12/12 |
| Navigation, inventory, release gate, modularity, emulator CI | pass |
| YAML | 8 valid |
| Audits | 0 vulnerabilities |

### Verified on GitHub Actions (commit `3164bf2`)

| Workflow | Result |
|---|---|
| Knowledge Base Tests | success (run 48721718266) |
| Agent Engine Tests | success — 14/14 pass (run 48721718262) |
| Capability CI | success — Node 20 and Node 22 backend, Android unit + lint + debug APK, emulator (run 48721718313) |
| Backend (both Node versions) | 326 tests: 325 pass, 1 skip, 0 fail |
| Android emulator instrumentation | 8/8 pass, 0 fail, 0 skip |
| Check runs | 6/6 success |
| Debug APK SHA-256 | `146a55fe12fab53c4029fb71ea9f6ef4b82a5b86c3a44fb204653eb003b1ff3f` |

### Blocked or skipped

- Live Supabase test: skipped; needs `SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_STORE=supabase`.
- Foundation Model Python tests: NOT RUN here; `pytest` is not installed. An earlier branch note recorded 176 pass, but this audit did not reproduce it.
- Phone QA: needs a real device.
- Production signing and certificate continuity: need the three signing
  secrets on `main`.

The local emulator run stays blocked because the working copy has no `/dev/kvm`.
The GitHub-hosted emulator job passed as listed above.

No secret, keystore or private key is committed. No paid service is enabled.
Product name is QUANTUM AI and the credit is "Creator by Bittu Pandit".

### Review notes

- `app/build.gradle.kts` keeps `applicationId com.bittupandit.astraquantumai`.
- Release publishing still needs a manual `workflow_dispatch` with both
  `build_signed_apk=true` and `publish_release=true`.
- A build-only run (`build_signed_apk=true`, `publish_release=false`) produces
  and uploads the signed APK without delta or release steps.
- The package ID stays `com.bittupandit.astraquantumai` for update
  compatibility. `astra-build-*` tags, `ASTRA_*` secret names and the
  `ASTRA-QUANTUM-AI.apk` asset name are legacy identifiers kept on purpose.
