# QUANTUM AI — live verification runbook

**Creator by Bittu Pandit**

This runbook lists the checks that need external credentials or hardware. Each
one is currently BLOCKED in this working copy. Do not mark a mock or local test
as live evidence.

## 1. Supabase shared rate limit

Needed: a Supabase project with `backend/migrations/002_api_rate_limits.sql`
applied, plus `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

```bash
export RATE_LIMIT_STORE=supabase
export SUPABASE_URL=https://<project>.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=...
./scripts/check-supabase-readiness.sh          # format only, no network
./scripts/check-supabase-readiness.sh --live    # real integration test
```

The live test starts two backend instances, sends three requests from one
client and expects `400, 400, 429`, then checks that a second client is not
limited. Keep the service-role key on the server only; the Android app never
receives it.

Offline coverage that already runs in CI:

```bash
cd backend && node --test rate-limit-supabase-local.test.js
```

It uses `backend/testing/fake-supabase.mjs`, which follows the same RPC
contract. It proves the client, the multi-instance limit and the fallback. It
does not prove a live project.

## 2. Emulator instrumentation

Needed: a Linux runner with `/dev/kvm`, the Android emulator package and a
system image. GitHub Actions `ubuntu-latest` provides these for the
`android-emulator` job.

```bash
./scripts/check-emulator-readiness.sh   # exit 3 lists missing host items
bash .github/scripts/run-emulator-tests.sh   # on a KVM host with an AVD
```

The static guard `./scripts/verify-emulator-ci.mjs` checks the workflow and
runner script. It does not boot an emulator.

## 3. Real phone QA

Needed: one unlocked Android phone with USB debugging.

```bash
./scripts/device-qa-smoke.sh app/build/outputs/apk/debug/app-debug.apk
```

Then complete `docs/DEVICE-QA-CHECKLIST.md` and record the APK SHA-256,
versionName/versionCode, device model, Android API level and tester. The
script writes these to `qa-artifacts/smoke-report.txt`.

## 4. GitHub push and pull request

Needed: a GitHub token with repository write access, or an authenticated `gh`.
Do not invent or paste a token. Save it as a project secret and push the branch
`fix/audit-critical-repairs`, then open a pull request against `main`.

```bash
./scripts/check-pr-readiness.sh
git push -u origin fix/audit-critical-repairs
```
