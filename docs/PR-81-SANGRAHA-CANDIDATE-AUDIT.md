# Sangraha candidate corpus audit — PR #81

**Status: candidate only; NOT approved for training.**  
**Audit date:** 2026-12-06  
**Scope:** first-pass public metadata review, not legal advice and not a substitute for a source-level rights/privacy audit.

## Decision

Use AI4Bharat Sangraha's **Verified Hindi** partition as the first candidate for a bounded pilot review. Do not download or train on it automatically. Keep the production dataset manifest empty until every approval gate below has evidence.

Exclude Sangraha Unverified and Synthetic from the initial pilot. The dataset card describes Unverified as material drawn from existing multilingual corpora and Synthetic as Wikimedia English translated into Indic languages and romanized. Their upstream rights, translation provenance, and contamination profile require separate review.

## Pinned candidate artifact (for review only)

- Dataset: https://huggingface.co/datasets/ai4bharat/sangraha
- Candidate path: `verified/hin.parquet`
- Immutable Hugging Face revision shown on the artifact page: `0c9510b4d6d908d32b8d76da877e64fd6c7a6086`
- Artifact page: https://huggingface.co/datasets/ai4bharat/sangraha/blob/0c9510b4d6d908d32b8d76da877e64fd6c7a6086/verified/hin.parquet
- Reported artifact size: 37.3 GB
- Reported SHA-256: `3504d62bd792734b59ac76640557de8d2b2067213f426c690fe664474784386d`
- Reported Xet object hash: `dd9e65b9b5069948d020470d5a261c47831ba53e50e4f1675846928a6067562e`
- Language: Hindi (`hi`)
- Format: Parquet; expected text field is `text` per the current dataset card. Reconfirm schema at the pinned revision before processing.
- Declared dataset-card license: CC-BY-4.0
- License text: https://creativecommons.org/licenses/by/4.0/

The artifact hash and size above are transcribed from the Hugging Face artifact page; they have **not** been independently recomputed by this repository because the 37.3 GB file has not been downloaded.

## What is established

1. The Hugging Face dataset card declares `cc-by-4.0` and lists Hindi among its language configurations.
2. The card describes three materially different components: Verified, Unverified, and Synthetic.
3. AI4Bharat's IndicLLMSuite documentation describes Verified as material from human-verified websites, OCR-extracted PDFs, and transcribed videos, podcasts, movies, and courses; Unverified as material drawn from existing multilingual corpora; and Synthetic as Wikimedia English translated into Indic languages and romanized.
4. AI4Bharat's paper is cited by the dataset card: Khan et al., *IndicLLMSuite: A Blueprint for Creating Pre-training and Fine-Tuning Datasets for Indian Languages*, arXiv:2403.06350.

## Unresolved gates — all must pass before approval

- **Underlying rights:** identify and review the actual source URLs/works and any applicable source-specific licenses/terms. A dataset-level CC-BY declaration does not, by itself, demonstrate that every third-party item was licensed for the intended downstream use.
- **Commercial-use decision:** obtain documented maintainer/legal review that the exact selected files may be used for the project's intended commercial and model-training purposes, including attribution and share-alike/other downstream obligations where applicable.
- **Privacy and consent:** inspect for personal/sensitive data, personal identifiers, consent/retention constraints, and opt-outs; define exclusion and deletion handling.
- **Attribution:** approve a complete attribution/notice bundle and preserve upstream paper and dataset citations.
- **Quality:** inspect representative samples for language correctness, OCR/transcription artifacts, spam, boilerplate, duplicates, unsafe content, and distribution imbalance.
- **Contamination:** document overlap checks against validation/test benchmarks and evaluation material; keep evaluation data disjoint.
- **Reproducibility:** independently download the exact pinned artifact, verify SHA-256 against the value above, record schema, row count, size, tool versions, and resulting processed-output hashes.
- **Compute and storage:** 37.3 GB is a substantial download before extraction/processing. Do not provision paid compute/storage or trigger a full training run without explicit cost approval.

## Repository processing rules

If and only if the gates above are approved, run the existing bounded Parquet adapter against the exact pinned artifact and record:
- `source_revision`: the immutable revision above;
- `source_files`: exactly [`verified/hin.parquet`];
- source SHA-256: independently verified hash;
- `license_id`: `CC-BY-4.0`;
- language: `hi`;
- explicit reviewer, review date, durable evidence reference, privacy review, and commercial-use approval.

The adapter currently emits `usage=not_permitted` and `review_status=pending`. Do not change these to approved until all gates are evidenced. Do not commit raw corpus data to Git.

## References

- Hugging Face dataset card: https://huggingface.co/datasets/ai4bharat/sangraha
- Pinned Hindi artifact page: https://huggingface.co/datasets/ai4bharat/sangraha/blob/0c9510b4d6d908d32b8d76da877e64fd6c7a6086/verified/hin.parquet
- AI4Bharat IndicLLMSuite documentation: https://github.com/AI4Bharat/IndicLLMSuite
- Dataset paper: https://arxiv.org/abs/2403.06350
- CC BY 4.0 legal code: https://creativecommons.org/licenses/by/4.0/

## Final disposition

**NO-GO for training at this time.**  
**GO only for bounded, no-cost metadata/sample inspection; NO full-corpus download or training approval.**  
This file records candidate provenance; it does not grant rights, approve the corpus, or claim that pretraining has occurred.


## Free-only inspection path (added 2026-12-06)

The owner has explicitly prohibited paid resources. Therefore:
- No paid GPU/CPU instances, cloud storage, subscriptions, or paid data services may be provisioned.
- Do not download the 37.3 GB monolithic Parquet artifact to a paid or constrained environment.
- Hugging Face Dataset Viewer documents a free /rows endpoint that can return up to 100 rows per request for supported Parquet-backed datasets, without downloading the complete dataset: https://huggingface.co/docs/dataset-viewer/en/rows
- First query the dataset-viewer /splits endpoint to discover whether this exact dataset/revision is supported and determine its config/split names. Then request a small, bounded sample (for example 20–50 rows) from the Verified Hindi configuration only. If the pinned revision cannot be selected by the viewer, or the endpoint does not support the dataset, stop; do not silently fall back to downloading the full artifact.
- Sample inspection is metadata/quality triage only. It cannot establish source-level copyright permissions, privacy/consent, representativeness, or commercial-use rights, and it does not authorize training.
- If a no-cost environment cannot hold or process the required sample, keep the audit at metadata-only status.

**Free-only disposition remains:** no training approval, no paid spend, and no full-corpus download. Any future compute/storage action must remain within a genuinely free tier and must not trigger automatic billing.


## Free Dataset Viewer probe result (2026-12-06)

- Official Hugging Face documentation confirms `/splits` discovers configs/splits and `/rows` returns up to 100 rows per request for supported Parquet-backed datasets.
- Attempted to access the live `/splits?dataset=ai4bharat/sangraha` endpoint from the available browsing environment; the endpoint response was inaccessible in this session. Therefore the actual viewer support, config/split identifiers, and sample rows remain **unverified**.
- No full dataset file was downloaded, no paid service was used, and no sample contents are claimed to have been inspected.
- Next safe step is a small `/splits` probe from a no-cost network environment; only if it returns a usable Verified Hindi split should a 20–50 row `/rows` sample be inspected. Stop on API error or unsupported dataset; never fall back to the 37.3 GB download.
