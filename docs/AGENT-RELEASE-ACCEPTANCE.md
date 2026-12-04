# QUANTUM AI Agent device acceptance and signed-release checklist

## Scope

PR #80 adds model-backed structured planning, strict local schema validation, an authenticated preview bound to a device ID and plan hash, one-time confirmation, and a fixed Android action allow-list. The backend Agent Engine validates bounded tasks; it does not run arbitrary model-authored tools or commands.

## Physical Android acceptance (must be run on a real device)

Use a non-production test account and a test note/URL/number/email. Record device model, Android version, app versionCode, backend deployment SHA, test date, and outcome. Do not include access tokens or personal data in evidence.

1. Install the candidate APK on a physical Android device. Confirm app launch, unlock, network connection, and authenticated backend access.
2. In Action, request a normal multi-step task. Confirm a structured plan appears, the schema version is 1, and no action runs before confirmation.
3. Confirm an invalid/expired preview, altered plan hash, different device ID, replayed confirmation, or backend validation failure does not launch an Android action.
4. Test `save note <test marker>`; explicitly confirm it; verify the note appears in Projects after navigating away and returning.
5. Test `open https://example.com`; explicitly confirm; verify only the browser opens. Test `http://example.com` and localhost URLs; verify they are rejected.
6. Test `dial <test number>` using a reserved/test number; verify only the system Dialer opens and no call is placed.
7. Test `compose email <test address>`; verify only the system email composer opens and no email is sent.
8. Test an unrecognized request; verify it remains Manual Review and no external action runs.
9. Reopen the app and verify saved-note persistence. Capture redacted screenshots/logs and mark every step PASS/FAIL.

CI emulator instrumentation is useful but does not replace this physical-device acceptance.

## Signed APK build

The repository's `.github/workflows/android-build.yml` already supports a manual signed-APK build on `main` using `workflow_dispatch` with `build_signed_apk=true` and `publish_release=false`.

Before dispatch, configure these repository Actions secrets in GitHub Settings > Secrets and variables > Actions: `ASTRA_KEYSTORE_BASE64`, `ASTRA_KEYSTORE_PASSWORD`, and `ASTRA_KEY_PASSWORD`. The workflow detects the key alias from the keystore; do not paste keystore bytes or passwords into an issue, chat, source file, or log. The signing keystore must be the same signing identity used by the installed app if an in-place update is intended.

After PR checks pass and the change is merged to `main`, run the Android Build workflow manually with signed build enabled and public release publishing disabled. Verify the `apksigner` certificate output and SHA-256 artifact, then install on a test device and confirm package/version/signing identity before any rollout.

## Release gate

Do not label the app production-ready until both (a) the signed APK is verified against the intended signing identity and (b) the physical-device acceptance checklist has recorded passing results. No physical-device result is asserted by this document.