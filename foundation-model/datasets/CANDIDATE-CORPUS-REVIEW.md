# QUANTUM AI — candidate corpus review (PR #81)

**Status: candidate identified; NOT approved for training.**

## Candidate: AI4Bharat Sangraha

- Dataset repository: https://huggingface.co/datasets/ai4bharat/sangraha
- Dataset card / paper: https://arxiv.org/abs/2403.06350
- Declared dataset license shown on the Hugging Face dataset page: CC-BY-4.0.
- Intended language coverage: Indic languages and English. Hindi and English subsets must be explicitly located and verified in the pinned dataset revision before any download or use.
- The dataset page exposes multiple subsets, including a `synthetic` subset. Do not silently mix synthetic material with naturally sourced text. Exclude synthetic data from the initial base-pretraining corpus unless its generation provenance and intended use are separately reviewed and documented.
- The corpus is large and distributed as Parquet. The current QUANTUM AI trainer expects a local UTF-8 text artifact and the corpus-preparation helper has conservative input-size limits. A bounded Parquet-to-text preparation adapter is now implemented in `prepare_parquet.py`. It streams Arrow batches, writes deterministic UTF-8 train/validation artifacts, records hashes, and uses a disk-backed SQLite exact-dedup index. It does not download, pin, or approve the source corpus; the maintainer must still choose and audit exact files/splits and run it locally.

## Required approval gates

A public dataset card and a declared CC-BY-4.0 tag are useful evidence, not a complete legal/provenance audit of every underlying source. Before training, a maintainer must:

1. Pin the exact Hugging Face dataset commit/revision and record file paths, split names, file sizes and SHA-256 values.
2. Review the full dataset card, paper, attribution requirements and source/derivation chain, including any third-party source terms.
3. Select only the intended Hindi and English language subsets; exclude synthetic/unverified subsets unless separately approved with explicit provenance.
4. Check privacy, personal/sensitive information, consent, harmful content, quality, duplicates and benchmark contamination. The current exact-deduplication helper does not perform these checks.
5. Preserve required attribution and notices, and obtain legal/maintainer sign-off for the intended use, including any commercial distribution.
6. Produce immutable local train/validation artifacts, compute their exact SHA-256 hashes, and record those hashes in `foundation-model/datasets/manifest.json`.
7. Keep validation/test corpora separate from all tokenizer learning, pretraining, SFT, reward-model and DPO/PPO training data.

## Manifest policy

The production manifest intentionally remains empty until actual artifact bytes are pinned and audited. Do not insert a fabricated hash, mark this candidate `usage=train`, or set `review_status=approved` based only on a public URL or license badge.

After approval, add separate records for the actual local artifacts with:
- `usage=train`, `split=train`, `review_status=approved` for the approved training shard;
- `usage=evaluate`, `split=validation` or `test`, `review_status=approved` for independently held-out artifacts.

The training CLI verifies the exact SHA-256 of the local corpus against the approved manifest before it will train. This guard must not be bypassed.

## Reproducible next command (after approved artifacts exist)

```bash
python -m unittest discover -s foundation-model -p 'test_*.py' -v
python foundation-model/train.py \
  --text-file ./approved-corpus/train.txt \
  --dataset-id APPROVED_DATASET_TRAIN_ID \
  --manifest foundation-model/datasets/manifest.json \
  --tokenizer bpe \
  --steps 5000 \
  --batch-size 16 \
  --block-size 128 \
  --output ./artifacts/quantum-foundation.pt
```

Tune steps, batch size, context length, model width/layers and corpus size only after measuring the available training hardware. The command above is a reproducible starting template, not evidence that training has already run or that the resulting small research model will be production-capable.


## Additional machine-enforced approval evidence

The manifest validator also requires a pinned `source_revision`, exact
`source_files`, reviewer identity, review date, durable review evidence and
an explicit privacy review for any approved train/evaluation record. Training
requires `commercial_use_approved: true` and `split=train`; evaluation
requires a held-out validation/test split. These fields are not populated in
this candidate review because no actual corpus artifact has been downloaded
and audited. The production manifest therefore remains empty by design.


## Current metadata re-check (2026-12-08)

A fresh review of the official Hugging Face dataset card confirms that Sangraha
contains materially different Verified, Unverified and Synthetic components.
The card describes Verified as web-crawled material, OCR-extracted PDFs and
audio/video transcriptions; Unverified as material sourced from existing
multilingual corpora; and Synthetic as translated/romanized Wikimedia text.
The Hub currently displays a CC-BY-4.0 dataset-level label. These facts do not
resolve the source-level rights, privacy, consent, attribution or commercial-use
questions listed above.

The pinned candidate in this audit is still the immutable revision and exact
artifact recorded earlier. The current moving `main` view shows the Hindi
Verified data under a sharded `verified/hin/` directory, while the previously
pinned artifact page is a 37.3 GB `verified/hin.parquet` object. Do not
silently replace the pinned revision or artifact with the moving `main`
layout; a new revision would require a new audit and hash record.

The official Dataset Viewer documentation describes `/splits` and `/rows`
endpoints and caps each `/rows` request at 100 rows for supported Parquet
exports. A live `/splits?dataset=ai4bharat/sangraha` request from this
session was inaccessible. Therefore the actual available config/split names,
viewer support at the pinned revision and sample rows remain **unverified**.
No corpus bytes or sample rows were downloaded or inspected, and no training
approval is granted. Continue only with a bounded no-cost metadata/sample
probe; stop if the viewer does not support the pinned artifact.
