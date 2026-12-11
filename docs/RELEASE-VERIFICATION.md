# QUANTUM AI release verification record

**Creator by Bittu Pandit**

This record covers the unsigned release package built from commit
`5c3ed1381ade587313d51c1eb81c4629ae4f0191` on branch
`fix/audit-critical-repairs`.

## Artifact facts

| Check | Result |
|---|---|
| File | `QUANTUM-AI-2.5.6-unsigned.apk` |
| SHA-256 | `a16ef6dc24f21e9684cd16840419d11c02c914a4cadb7e9be43e5c9e7c0770cf` |
| Size | 104,133,230 bytes |
| ZIP integrity (`unzip -t`) | pass |
| Package ID | `com.bittupandit.astraquantumai` |
| versionName / versionCode | 2.5.6 / 256 |
| application label | Quantum AI |
| minSdk / targetSdk | 24 / 35 |
| `apksigner verify` | **DOES NOT VERIFY** — `Missing META-INF/MANIFEST.MF` |
| Production certificate | none; not signed |
| Install/update test | not run (no signed APK, no device) |

## Reproduce

```bash
export JAVA_HOME=<jdk17>
export ANDROID_HOME=<android-sdk>
./gradlew assembleRelease
sha256sum app/build/outputs/apk/release/app-release-unsigned.apk
unzip -t app/build/outputs/apk/release/app-release-unsigned.apk
aapt dump badging app/build/outputs/apk/release/app-release-unsigned.apk | head -n 1
apksigner verify --print-certs app/build/outputs/apk/release/app-release-unsigned.apk
```

The rebuild is not byte-identical across runs because Gradle writes new
timestamps. Record the SHA-256 of the exact file you ship.

## Verification after signing

```bash
apksigner sign --ks <production.jks> --out QUANTUM-AI-2.5.6-release.apk \
  app/build/outputs/apk/release/app-release-unsigned.apk
./scripts/verify-apk-signature.sh QUANTUM-AI-2.5.6-release.apk \
  app/src/main/assets/update_signer.pem com.bittupandit.astraquantumai
./scripts/verify-signing-continuity.sh QUANTUM-AI-2.5.6-release.apk <previous-release.apk>
```

Then record the signer certificate SHA-256, install over the previous release
and follow `docs/DEVICE-QA-CHECKLIST.md` section 13.

## Test evidence kept from the branch

| Suite | Result |
|---|---|
| Backend `npm test` | 317 tests: 316 pass, 1 skip (live Supabase), 0 fail |
| Android unit tests | 113 pass |
| Foundation Model | 176 pass |
| Website | 22 pass |
| Android lint | 0 error |
| Signing pipeline self-test | 7/7 pass (throwaway keys) |
| Device QA fake-adb test | 8 checks pass |
| Readiness script tests | 12/12 pass |
| Navigation / inventory / release gate / modularity / emulator CI | pass |
| YAML workflows | 8 valid |
| Dependency audit (backend, website) | 0 vulnerabilities |

## What this record does not claim

- It does not claim a signed release.
- It does not claim a device install or update.
- It does not claim a live Supabase, Groq or IBM result.
- It does not claim the emulator instrumentation ran.
