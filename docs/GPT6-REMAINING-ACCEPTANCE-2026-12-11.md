# QUANTUM AI — GPT-6 remaining acceptance gates

**Follow-up to PR #92**  
**Baseline:** `3bdc2eded881335cde9c5c3b3ecdcf2673f06ee5`  
**Rule:** Code, emulator CI, archive metadata and AI-assisted checks do not replace physical-device evidence or independent human approval.

This document tracks only the three gates that remained after PR #92. It does not mark any external gate complete without its required evidence.

## 1. Complete source recovery archive

### Required contents
- Working-tree source snapshot from the exact main commit, with Git LFS content materialized.
- Separate Git bundle preserving repository refs and commit history.
- Separate archive of fetched Git LFS objects and a tracked-LFS pointer inventory.
- Every asset from every published GitHub Release, organized by release tag.
- SHA-256 for every downloaded release asset and each generated archive.
- Recovery metadata recording repository, source commit, workflow run, counts and byte totals.
- No secrets, keystores or local environment files.

### Automation added in this follow-up
Run **Actions → QUANTUM AI Full Source Recovery Archive → Run workflow** on `main`, leaving `include_all_release_assets=true`. The workflow downloads and size-checks every published release asset, computes SHA-256 values, verifies the Git bundle and uploads one recovery artifact named `QUANTUM-AI-FULL-SOURCE-RECOVERY`.

At the 2026-12-11 inventory, the public repository exposed 64 releases, 514 assets and 7,647,727,329 bytes of release assets. The workflow completed successfully on `main` commit `b0466ffef286fdf533723fa57171b9d7abd8f649` (run `48651210436`); all nine job steps passed, including Git bundle verification, Git LFS integrity, release-asset inventory/size checks, checksum generation and artifact upload. GitHub reports artifact `QUANTUM-AI-FULL-SOURCE-RECOVERY` (ID `16459076753`, 5,005,949,632 bytes). The remaining gate is to download the artifact and independently verify `SHA256SUMS` and its internal inventories; successful upload alone does not prove a usable restore.

The checked-in source manifest had been pinned to the earlier `67b9a9ad19a0f3462b808af13a209f2e1d825eb6` commit and therefore did not describe the recovery run's source. This change regenerates it against the exact `main` recovery baseline `b0466ffef286fdf533723fa57171b9d7abd8f649`: 259 files, 50 directories, 309 tree entries, no truncated tree and no non-file entries. It intentionally describes the immutable recovery baseline, not this follow-up PR's added changes.

## 2. Scanned-PDF OCR on Android

### Instrumented test added
`PdfOcrDeviceInstrumentedTest` creates an image-only PDF (not a text-layer PDF), stores it through MediaStore, and invokes the real `PdfOcrExtractor.extract` path. It checks for both Latin-script and Devanagari output and removes its temporary PDF afterward.

The existing Capability CI emulator job runs Android instrumentation tests. Run `48644387286` completed successfully; its Android emulator instrumentation job and all listed steps passed. This proves the generated regression fixture on that emulator only.

### Physical handset acceptance still required
On the owner's actual Android phone:
1. Install the exact tested APK and record device model, Android version, versionCode, APK SHA-256 and signer certificate SHA-256.
2. Run the scanned-PDF instrumentation test (or the same image-only Hindi/English PDF through the app if instrumentation cannot be run on that handset).
3. Record extracted text, elapsed time, any model-download/network requirement, and redacted failure logs.
4. Repeat with a real scanned PDF supplied for acceptance; do not use a selectable-text PDF as a substitute.
5. Record pass/fail and attach evidence without exposing personal document contents.

Do not mark physical-device OCR complete from GitHub-hosted emulator CI.

## 3. Independent bilingual benchmark review

PR #86 contains 74 prompts in 37 Hindi/English pairs. Its existing worksheet is:

`foundation-model/datasets/drafts/INDEPENDENT-BILINGUAL-REVIEW-WORKSHEET.md`

It requires **two independent human reviewers** to assess all 37 pairs separately, including translation equivalence, assumptions, numbers/units, reference-answer correctness, Hindi naturalness, clarity and ambiguity. Each reviewer must provide their name/account, relevant language competence, date, item-level decisions, corrections and a final signed review URL or equivalent verifiable evidence.

After corrections, the dataset must be versioned, revalidated, contamination/overlap reviewed, and explicitly approved by the maintainer before promotion to an evaluation manifest. It remains a draft and must not be used for training or official evaluation until then.

AI-assisted inspection, including this assistant's own reading, is not an independent human review. Do not invent reviewer identities, signatures or approvals. No reviewer is recorded as having completed this work in this change.

## Current truth table

| Gate | Code / preparation | External acceptance |
|---|---|---|
| Source archive | Workflow executed successfully; recovery artifact uploaded (run `48651210436`) | Artifact download and independent checksum/inventory verification pending |
| Scanned-PDF OCR | Image-only PDF instrumentation test added; emulator run `48644387286` passed | Physical handset evidence and real scanned-PDF acceptance pending |
| Benchmark v2 | Existing 37-pair worksheet retained | No PR #86 reviews or requested reviewers recorded; two independent human reviews and maintainer approval pending |

**No production benchmark promotion, source deletion, signing-key change, release publication or deployment is authorized by this follow-up.**
