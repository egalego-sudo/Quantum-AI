# QUANTUM AI dataset governance

This directory is the source-of-truth registry for datasets considered by the
foundation-model training pipeline. It intentionally starts empty: no dataset
is approved merely because it is publicly reachable.

Before adding a dataset, record its provenance, exact license, language coverage,
content checksum, intended split, and explicit permitted use. A dataset with
unknown or ambiguous rights must not be used for training.

## Required record fields

- `id`: stable unique identifier.
- `name`: human-readable dataset name.
- `source_url`: HTTPS origin or canonical dataset page.
- `license_id`: SPDX identifier when available; otherwise a precise license name.
- `license_url`: HTTPS URL to the license terms.
- `languages`: non-empty BCP-47 language-tag list (for example `en`, `hi`).
- `sha256`: SHA-256 of the exact downloaded artifact (64 lowercase hex chars).
- `usage`: one of `train`, `evaluate`, `reference_only`, or `not_permitted`.
- `split`: one of `train`, `validation`, `test`, or `unspecified`.
- `attribution`: attribution text or an explicit statement that none is required.
- `review_status`: `approved`, `pending`, or `rejected`.

Optional fields: `version`, `size_bytes`, `notes`.

## Safety rules

1. Never infer permission from public availability.
2. Do not train on records unless `usage=train` and `review_status=approved`.
3. Keep evaluation/test material out of training.
4. Store exact artifact hashes; a changed artifact requires a new review.
5. Respect opt-outs, personal-data restrictions, retention limits, and applicable law.
6. Do not commit dataset payloads, credentials, or personal data to this repository.

## Validate

From the repository root:

```sh
python foundation-model/datasets/validate_manifest.py
python foundation-model/datasets/test_manifest.py
```

The validator checks registry integrity only. It does not provide legal advice or
prove that a license grants the proposed use; human review remains mandatory.


## Parquet preparation

`prepare_parquet.py` streams selected text columns in bounded Arrow batches and stores exact-document hashes in a temporary disk-backed SQLite index (with a bounded SQLite page cache), rather than retaining every hash in Python memory. It emits train/validation text files and a pending manifest draft. The helper does not fetch or approve sources. Review the exact revision, file/split provenance, underlying rights, attribution, privacy/consent, quality and contamination before any use. Install `pyarrow` to run it; see the foundation-model README for the command.


The Parquet preparation adapter uses a temporary disk-backed SQLite index for exact deduplication, with an 8 MiB SQLite page cache. This avoids retaining all document hashes in Python memory. The index is temporary and is deleted after preparation; retain the source Parquet file and output hashes for auditability.


## Approval evidence required

Do not mark a training/evaluation record approved until it includes the pinned
`source_revision`, exact `source_files`, `reviewed_by`, ISO-style
`reviewed_at`, and a durable `review_evidence` reference. Set
`privacy_review: true` only after reviewing personal/sensitive data and
consent. Training additionally requires explicit
`commercial_use_approved: true`; evaluation records must be in a held-out
validation/test split. The validator rejects approved records missing these
fields or with contradictory usage/split values. Hashes identify bytes; they
do not prove legal rights.


## Hindi Common Voice ASR subset audit (candidate only)

The exploratory mirror `dhruvkys/hi-asr-1k` is an ASR-only dataset, not a
general Hindi language-model corpus. Pin the exact Hub revision before fetching
it. The audit utility is deliberately read-only and never writes to the
production manifest:

```sh
python foundation-model/datasets/audit_common_voice_asr_subset.py \
  --root /path/to/hi-asr-1k-snapshot \
  --revision 46992089b3da520258998070658f72e43c4d8be6 \
  --train-metadata metadata.tsv \
  --test-metadata metadata.csv \
  --output /tmp/hi-asr-audit.json
```

The `.csv` test metadata is documented as tab-separated. The report hashes
each matched MP3 and emits a deterministic aggregate hash per split. It also
reports missing/unmatched audio, extra clips, duplicate references, blank
transcripts, and speaker-ID overlap if `client_id` is actually present in both
metadata files. If speaker IDs are missing or empty, the report explicitly
says leakage is not assessable; it never infers a clean split from absent IDs.
The tool does not print transcript/audio contents.

Important card caveat: the mirror's train metadata lists 9,000 transcript
references, but the card says only 1,000 matching train audio clips are
included. The auditor therefore reports the unmatched metadata rows rather
than silently treating all 9,000 as usable examples. Inspect and reconcile
these rows against the actual pinned snapshot before using any subset.

A successful structural audit is not legal, privacy, consent, source-lineage,
speaker-leakage, or human transcription-quality approval. Mozilla Common Voice
documents CC0 for its contributions and says not to attempt to identify
speakers; the mirror does not identify the exact upstream Common Voice release
in its card. Keep this dataset out of the training/evaluation manifest until
the exact upstream release, permissions, privacy, split integrity, and human
quality review are documented and an authorized maintainer approves it.


## Official Mozilla Data Collective Common Voice Hindi v27.0 (candidate only)

The preferred source candidate is the official **Common Voice Scripted Speech
27.0 - Hindi** release (locale `hi`, ASR, MP3, catalog-listed size 546.57 MB,
CC0-1.0). Mozilla's release documentation describes the official archive layout
as a locale directory containing `clips/`, `train.tsv`, `dev.tsv`,
`test.tsv`, and other validation buckets. The official split files include
`client_id`, `path`, and `sentence`; Mozilla documents train/dev/test as
speaker-separated splits. See the official
[release format](https://github.com/common-voice/cv-dataset/blob/main/datasets/scripted-speech/README.md)
and [dataset access/privacy guidance](https://common-voice.github.io/common-voice-docs/en/datasets/).

The audit-only utility for the official MDC artifact is separate from the
third-party mirror auditor:

```sh
python foundation-model/datasets/audit_mdc_common_voice_release.py \
  --archive /path/to/official-common-voice-hi-v27.tar.gz \
  --root /path/to/safely-extracted/cv-corpus-27.0-2026-09-11/hi \
  --dataset-id YOUR_EXACT_MDC_DATASET_ID \
  --version 27.0 \
  --expected-sha256 YOUR_OFFICIAL_SHA256_IF_PUBLISHED \
  --output /tmp/mdc-hi-v27-audit.json
```

Obtain the archive only through Mozilla Data Collective after completing its
account/profile and terms requirements. The API documentation says dataset
download creation requires an API key and already-completed access requirements;
public catalog/Croissant metadata is separate from authenticated download. Do
not place an API key in the repository, source code, logs, or command history.
The official checksum argument is optional only because the catalog may not
publish one; the tool always computes the downloaded archive SHA-256 and marks
whether an official checksum was actually compared.

Safely extract the archive with a trusted extractor that rejects absolute paths,
parent traversal, and unsafe symlinks before running the audit. The auditor
rejects symlinked metadata, clips, and clip directories; hashes the archive and
every matched train/dev/test MP3; checks missing/empty audio, duplicate paths,
blank transcripts, and speaker overlap across all three splits. It emits no
transcript/audio content and always reports candidate-only with training and
evaluation disabled. It does not decide rights, speaker identity, privacy
compliance, or transcription correctness.

The MDC download is not yet present in this repository or execution workspace.
Do not fill the dataset ID, archive hash, or manifest by guesswork. Keep
`manifest.json` empty until the exact official artifact has been downloaded,
audited, independently reviewed, and explicitly approved.


Privacy hardening: the official MDC auditor never serializes raw `client_id`
values into its JSON report. It reports only which split pairs overlap, and
rejects a symlinked locale root before resolving it. Treat audit reports and
per-clip hashes as controlled audit artifacts; do not publish them with dataset
payloads or attempt to identify contributors.

## Independent training and evaluation gates

The training CLI requires two distinct manifest records and two separately
hashed local artifacts:

- Training input: `usage=train`, `review_status=approved`, `split=train`.
- Checkpoint-selection input: `usage=evaluate`, `review_status=approved`,
  `split=validation`.

The training loop does not carve a validation slice out of the training file.
It reads both approved files through no-follow, stable descriptors and binds
the exact bytes tokenized to the approved SHA-256 values. A `test` split is
not accepted for repeated checkpoint selection; reserve it for final
evaluation after model selection. Resume checkpoints are bound to both the
training and validation dataset IDs and hashes. A changed validation corpus
requires a new training run rather than silently resuming against a different
selection set.

These checks enforce artifact identity and the repository's explicit review
fields; they do not independently establish copyright ownership, consent,
privacy compliance, or the truth of human review attestations. The production
manifest remains empty until an authorized maintainer reviews real artifacts.
