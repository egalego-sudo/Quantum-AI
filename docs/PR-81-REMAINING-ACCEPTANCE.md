# QUANTUM AI PR #81 — remaining acceptance gates

**Code status is not the same as production acceptance.** This checklist records what can be verified in repository CI and what requires real data, account access, signing material, or a physical Android handset. Do not mark an external gate complete from a mock test.

## 1. Foundation corpus and real pretraining

Repository code now supports UTF-8 and BPE tokenization, checkpointed pretraining/resume, Parquet streaming preparation, deterministic splitting, exact deduplication through a temporary SQLite index, SFT initialization, reward-model/DPO/PPO research runs, held-out language-model and reasoning evaluation, and FP32/INT8 comparison.

Before a real run:

1. Select and pin a specific corpus revision and exact file list.
2. Review source/derivative rights, attribution, privacy/consent, personal and sensitive data, quality, harmful content, benchmark contamination, and intended commercial use.
3. Download only approved files to a controlled local storage location; preserve original bytes and provenance.
4. Prepare immutable train and held-out validation/test artifacts. Keep all held-out material out of tokenizer learning, pretraining, SFT, reward, DPO, and PPO inputs.
5. Review the generated manifest draft. An approved training record must include source revision, source files, reviewer, review date, review evidence, `privacy_review: true`, `commercial_use_approved: true`, `usage: train`, and `split: train`. Evaluation records require `usage: evaluate` and a held-out validation/test split.
6. Run the trainer on explicitly approved artifacts, preserve the exact config, logs, checkpoint SHA-256, parent checkpoint (for SFT/alignment), hardware and compute cost.
7. Run held-out benchmarks without tuning on the test split. Have independent reviewers inspect outputs and safety failures.

The repository manifest is intentionally empty: no corpus artifact has yet been pinned and audited. A dataset-card license label alone is not legal approval. No data is downloaded and no paid compute is provisioned automatically.

## 2. Supabase live activation

The backend contains Auth and account-scoped opt-in memory code, SQL migration, mock-based unit tests, and static migration security checks. Production activation still requires the project owner:

1. Open the intended Supabase project and review billing/region/data-retention settings.
2. Apply `backend/migrations/001_user_profiles.sql` in the SQL editor and verify both tables, RLS policies, triggers, grants and indexes.
3. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` as private backend environment secrets only. Never put the service-role key in Android, Git, logs, or chat.
4. Configure Auth Site URL, allowed redirect URLs, email confirmation, SMTP sender/domain and password-recovery template. Test delivery to an account you control.
5. Verify signup/email confirmation, login, profile, refresh-token rotation, logout, password reset/update, reauthentication before deletion, and account deletion.
6. With two separately controlled test accounts, prove that account A cannot read, overwrite, search or delete account B's memory. Verify cloud memory remains off until the user opts in.
7. Inspect backend logs for secret/token leakage and record the migration/project identifier and test evidence.

The current project has no live Supabase credentials or authorized connected project in this workflow. Mock tests do not prove the migration is applied or that SMTP works.

## 3. Signed Release APK

The release-capable workflow runs from `main` and requires explicit manual dispatch. It can build a signed artifact without publishing a release, or publish only when the separate publish input is explicitly enabled.

Required GitHub Actions secrets (values must remain private):

- `ASTRA_KEYSTORE_BASE64`
- `ASTRA_KEYSTORE_PASSWORD`
- `ASTRA_KEY_ALIAS` (workflow also detects the alias from the keystore)
- `ASTRA_KEY_PASSWORD`

The secret names are legacy workflow identifiers; they do not change the current QUANTUM AI product branding. The user/repository owner must verify the existing signing key is the same persistent key used by installed builds. Do not create a new key or rotate signing identity casually: Android will reject an update signed with a different certificate. Never paste secrets or keystore bytes into ChatGPT. First run a signed build with `build_signed_apk=true` and `publish_release=false`; verify apksigner output and SHA-256, then test installation/update. Publishing requires a separate explicit decision.

No signed artifact is claimed by this PR's debug CI.

## 4. Physical-device acceptance

After installing the signed APK on the actual target phone, record model, Android version, build/version code, signer certificate SHA-256 and APK SHA-256. Test fresh install and upgrade, app lock, account login/logout, chat and vision, Hindi voice input/TTS, file/PDF analysis, memory opt-in/off, project/history persistence, offline mode, network loss/recovery, app background/restore, permissions, battery/thermal behavior and update verification. Capture logs for failures with tokens and personal data redacted. Emulator E2E is necessary but not a substitute for this handset test.

## 5. Evidence required before declaring PR #81 production-ready

- Pinned and reviewed lawful training and held-out corpora with non-empty approved manifest entries.
- Real reproducible pretraining checkpoint and its SHA-256, with training logs and compute provenance.
- Independent held-out benchmark results and human evaluation; safety review for SFT/reward/DPO/PPO outputs.
- Live Supabase migration and account-isolation/SMTP acceptance evidence, if cloud accounts are enabled.
- Verified signed APK and signer identity.
- Physical handset acceptance report.

Until those artifacts exist, describe the repository as an experimental research implementation with tested code paths—not a trained, independently benchmarked, or production-aligned foundation model.


## 6. Agent preview lifecycle and restart behavior

Agent previews are intentionally held in bounded, process-local memory with a
10-minute expiry. A backend restart or process replacement invalidates every
outstanding preview and its confirmation token; the Android client must create
a fresh preview and ask the user to review and confirm it again. A missing
preview must never be treated as implicitly confirmed, restored from client
claims, or executed after restart. This avoids persisting device-bound
authorization state in an unreviewed store.

The backend test suite also covers concurrent confirmation: only one request
may claim a preview, and a competing request receives HTTP 409. This is a
backend state-machine guarantee, not evidence that an Android action was
executed. Android remains responsible for its allow-listed action and any
required system-level confirmation.

## 7. Draft bilingual benchmark v2

PR #86 carries a draft of 74 prompts in 37 matched Hindi/English pairs across
ten categories. Its validator suite contains 13 unit tests; the PR reports
13/13 passing in Capability CI. This is structural validation only. The
benchmark remains a draft, outside the production manifest, and is not
approved for training or official evaluation. Independent bilingual review,
answer verification, contamination review and an explicit approval record
remain required.
