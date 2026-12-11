# Pull request — ready to open

**Base:** `main`  **Head:** `fix/audit-critical-repairs`  **Commits:** 28

## Title

Harden release signing, provider handling and rate limits

## Description

This branch closes the local audit findings for QUANTUM AI and prepares the
release path. It adds no new runtime dependency and does not change the
application ID.

### What changed

- **Android structure:** `MainActivity.kt` is 229 lines. Security helpers,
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
| Backend | 317 tests: 316 pass, 1 skip (live Supabase), 0 fail |
| Android unit | 113 pass |
| Foundation Model | 176 pass |
| Website | 22 pass |
| Lint | 0 error |
| Debug / release / androidTest builds | success |
| Signing self-test | 7/7 with throwaway keys |
| Device QA harness | 8 checks with fake adb |
| Readiness scripts | 12/12 |
| Navigation, inventory, release gate, modularity, emulator CI | pass |
| YAML | 8 valid |
| Audits | 0 vulnerabilities |

### Blocked in the branch

- Live Supabase test: needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
  `RATE_LIMIT_STORE=supabase`.
- Emulator instrumentation: needs a KVM runner.
- Phone QA: needs a real device.
- Production signing continuity: needs the three signing secrets.
- GitHub push: needs a write token; this branch has not been pushed.

No secret, keystore or private key is committed. No paid service is enabled.
Product name is QUANTUM AI and the credit is "Creator by Bittu Pandit".

### Review notes

- `app/build.gradle.kts` keeps `applicationId com.bittupandit.astraquantumai`.
- Release publishing still needs a manual `workflow_dispatch` with
  `publish_release=true`.
- The release APK in this branch is unsigned; do not publish it.
