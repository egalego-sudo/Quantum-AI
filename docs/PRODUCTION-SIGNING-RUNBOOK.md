# QUANTUM AI — production signing runbook

**Creator by Bittu Pandit**

This runbook covers the final production signing and certificate-continuity
steps. It uses only the persistent QUANTUM AI upload key. A temporary or
throwaway certificate must never be used for a production or public build.

## Required GitHub Actions secrets

Add these in **Settings → Secrets and variables → Actions**:

| Secret | Meaning |
|---|---|
| `ASTRA_KEYSTORE_BASE64` | Base64 of the persistent upload keystore (`.jks`) |
| `ASTRA_KEYSTORE_PASSWORD` | Keystore password |
| `ASTRA_KEY_PASSWORD` | Private-key password |

Keep the keystore file and both passwords in the owner's offline backup. Do not
commit them. Do not paste their values into issues, logs or chat.

## Pre-flight (no secret is printed)

```bash
export ASTRA_KEYSTORE_BASE64=... ASTRA_KEYSTORE_PASSWORD=... ASTRA_KEY_PASSWORD=...
./scripts/check-signing-readiness.sh
```

Expected when the secrets are missing: exit 3 and clear `BLOCKED` lines.
The script decodes the keystore only in a private temp directory, prints the
alias and the certificate SHA-256 fingerprint, and deletes the copy on exit.

Record the fingerprint. It is the identity of the QUANTUM AI upload key.

## Build and verify

1. Run **Actions → QUANTUM AI Android Build → Run workflow** on `main` with
   `build_signed_apk=true` and `publish_release=false` to build and keep the
   signed APK artifact. Set `publish_release=true` only when the release should
   be public. Publishing also requires `build_signed_apk=true` and all three
   signing secrets; otherwise the run stops before any release step.
2. The workflow signs with the persistent key, then runs:
   - `scripts/verify-apk-signature.sh` — signer certificate, package ID and
     launcher icon.
   - `scripts/verify-signing-continuity.sh` — compares the new signer with the
     last published `astra-build-*` release APK.
3. Record from the workflow log:
   - APK SHA-256
   - `versionCode` / `versionName`
   - certificate SHA-256 fingerprint
   - continuity result and the baseline release tag

## Continuity rules

- Same fingerprint as the last public release: devices can install the update.
- Different fingerprint: **stop**. Do not publish. Android rejects the update
  with `INSTALL_FAILED_UPDATE_INCOMPATIBLE` and users would need to uninstall,
  which deletes app data.
- No previous signed release exists: the first signed release sets the
  baseline. A readable, empty release list takes this path automatically.
  Record its fingerprint in the release notes and in this document's run log;
  later builds must match it.
- The check fails closed. If `gh` is missing, the release list cannot be read,
  the download fails, the release has no APK, or the previous APK is unsigned
  or unreadable, the workflow stops. It never skips a continuity check.
- To run the first-release path on a machine without `gh`, set
  `QUANTUM_FIRST_RELEASE=true` on purpose. If `gh` is available and finds a
  published release, the flag is rejected; it cannot skip that comparison.
- The check compares both the signer certificate and the package ID
  (`com.bittupandit.astraquantumai`).

## Local proof that the checks work

```bash
./scripts/test-signing-pipeline.sh app/build/outputs/apk/release/app-release-unsigned.apk
```

15 cases pass with throwaway keys in `/tmp`: correct signer, wrong signer,
unsigned APK, wrong package, continuity match, continuity change, unsigned
baseline rejection, missing APK, invalid APK, missing `gh`, failed download,
release without an APK, empty release list (first release), an explicit
first-release run, and rejection of that flag when a release exists. This
proves the verification code. It is **not** production signing evidence.

## Unsigned release package

`release-package/QUANTUM-AI-2.5.6-unsigned.apk` is the current unsigned
release build. It fails `apksigner verify` by design and must not be
installed or published. Sign it with the persistent upload key, then run the
verification steps above before any install or update test.

## Legacy identifiers kept for compatibility

These names still contain `ASTRA` on purpose. Renaming them would break
existing deployments, update URLs or signing-continuity baselines:

- GitHub secrets `ASTRA_KEYSTORE_BASE64`, `ASTRA_KEYSTORE_PASSWORD`,
  `ASTRA_KEY_PASSWORD`, `ASTRA_KEY_ALIAS`.
- Release tags `astra-build-*` and the asset name `ASTRA-QUANTUM-AI.apk`.
- The package ID `com.bittupandit.astraquantumai` and the internal Kotlin
  package/namespace.

All user-visible names are QUANTUM AI. The credit stays
"Creator by Bittu Pandit".

## Current status

No production keystore is available to this working copy. Production signing
and certificate continuity stay **BLOCKED** until the owner adds the three
secrets and runs the signed workflow.
