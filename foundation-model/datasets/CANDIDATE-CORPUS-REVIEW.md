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


## 2026-12-10 source-triage update — Hindi, English, parallel text, and code

This is a source-level triage only. No candidate archive or Parquet shard was downloaded, no artifact SHA-256 was produced, and no manifest record was added. The public license statement for a collection is not treated as proof that every underlying work is cleared for the intended use.

### Candidate disposition

| Candidate | Publicly documented facts | Current disposition |
|---|---|---|
| AI4Bharat Sangraha | Dataset card declares CC-BY-4.0 and separates `verified`, `unverified`, and `synthetic` subsets. The card lists Hindi and English under verified data. Verified content includes scraped websites, OCR-extracted PDFs, and transcribed videos/podcasts/courses. | **First Hindi/English text candidate for deeper source review**, restricted initially to exact `verified/hin` and `verified/eng` paths. Exclude `unverified` and `synthetic`. The card's CC-BY-4.0 declaration does not by itself resolve underlying website/PDF/audio rights, privacy, consent, or attribution. Pin the exact repository commit and exact Parquet file paths before any acquisition. |
| HPLT v2 Hindi | Official page lists Hindi (Devanagari), CC0 packaging, source class CC/IA, and very large files (deduplicated 176.45 GB; cleaned 109.37 GB). HPLT explicitly says it does not own the underlying text, licenses the packaging CC0, and makes users responsible for applicable legal compliance; it also has a notice-and-takedown process. | **Defer.** Scale is unsuitable for the first bounded/low-cost pass, and CC0 packaging does not settle rights in every underlying source work. Do not infer blanket commercial training clearance. |
| IndicTrans2 BPCC | Official project distinguishes BPCC-Mined / existing seed corpora (CC0 packaging), BPCC-H-Wiki and BPCC-H-Daily (CC-BY-4.0), IN22 evaluation sets (CC-BY-4.0), and model checkpoints/code (MIT). The project expressly says it does not own the source text in several CC0-packaged components. | **Potential parallel-text candidate, not general base-corpus approval.** Review each named component separately; preserve attribution for CC-BY components. Keep IN22 as benchmark-only and never merge it into training. Do not treat BPCC packaging CC0 as a blanket waiver of source-text rights. |
| IIT Bombay English-Hindi corpus (OPUS listing) | OPUS identifies the compiled corpus as CC-BY-NC 4.0 and notes that component corpora retain their own licenses. | **Reject for commercial training.** Non-commercial terms conflict with the project's intended commercial-distribution gate. Do not add it to the production manifest. |
| The Stack v2 | BigCode card says source files retain their original repository licenses and provides provenance; current access requires terms acceptance and contact information. | **Defer.** No gated terms will be accepted on the user's behalf. Even after access, require per-file source/license/provenance filtering and compliance; the collection is not a single blanket permissive license. |
| CodeSearchNet | Official GitHub project documents code from GitHub repositories; dataset examples retain their source-repository licenses, and the original documentation points to language-specific license metadata. | **Potential code candidate only after per-repository license reconstruction.** The MIT license on the CodeSearchNet tooling/repository is not the license for all extracted code. Avoid unofficial mirrors as the authority for rights. |

### Recommended acquisition order

1. **Small Hindi/English text trial:** inspect only the pinned Sangraha `verified/hin` and `verified/eng` file manifests. Before downloading, record the exact upstream commit, paths, byte sizes, row schemas, and any source/license metadata exposed by the card or data files. Then obtain a small, authorized sample for source-level privacy, attribution, quality, and rights review. A sample pass does not authorize the rest of the shard.
2. **Parallel-text research candidate:** inspect BPCC components independently, with a component-to-source/license matrix. Keep CC-BY components and benchmark sets segregated. Do not conflate a translation pair's packaging license with rights in the source sentences.
3. **Code:** start with a small allowlist of individually reviewed repositories under licenses compatible with intended commercial distribution (for example, MIT, Apache-2.0, BSD-2-Clause/3-Clause, or CC0 where applicable). Pin each repository commit and preserve per-file path, SPDX/license evidence, copyright notices, and attribution. Do not ingest all of CodeSearchNet or The Stack v2 without this mapping.
4. **Held-out tests:** use a separately curated benchmark source, with frozen source revision and artifact hash, never any source used to train the tokenizer, base model, SFT, reward model, DPO, or PPO.

### Stop conditions

- No automatic download, gated access request, or acceptance of click-through terms.
- No API keys or account credentials in source, logs, or chat.
- No guessed revision, file path, source license, artifact size, or SHA-256.
- No use of benchmark/test data in training or tokenizer fitting.
- No production-manifest entry until the exact local artifact is hashed and all required human/legal/privacy/quality review evidence is complete.
- If a source component cannot be traced to a compatible license and permitted use, exclude that component rather than treating a dataset-wide badge as sufficient.

### Public source references inspected

- Sangraha dataset card: https://huggingface.co/datasets/ai4bharat/sangraha
- Sangraha verified subset file listing: https://huggingface.co/datasets/ai4bharat/sangraha/tree/main/verified
- HPLT v2 dataset and Terms of Use: https://hplt-project.org/datasets/v2.0
- IndicTrans2 component license table: https://github.com/AI4Bharat/IndicTrans2
- IIT Bombay English-Hindi OPUS entry: https://opus.nlpl.eu/datasets/IITB
- BigCode The Stack v2 dataset card: https://huggingface.co/datasets/bigcode/the-stack-v2
- CodeSearchNet original repository: https://github.com/github/CodeSearchNet

**Decision:** Sangraha `verified/hin` + `verified/eng` is the best next *candidate to inspect*, not an approved corpus. HPLT is deferred due scale and underlying-source terms; BPCC needs component-level rights review; IITB CC-BY-NC is excluded for commercial training; code datasets remain blocked pending per-repository license reconstruction. Production manifest remains empty.


### 2026-12-10 follow-up — pinned Sangraha metadata and size inspection

The public Hugging Face pages were inspected directly for the current `main` revision and the exact Hindi/English `verified` directories. This remains metadata inspection only; no Parquet bytes were downloaded.

**Revision evidence**
- Dataset repository HEAD represented by the latest README update: `8b813c3f62d37b2fa174d68c31e8b35ae2fe85e8` (2025-03-05).
- The latest commit shown for both `verified/hin` and `verified/eng` directory contents is `654c02de6fa4cff1e3ade4e5c9242bedc7ad7629` ("Removed dask index from parquets", 2024-04-07).
- For reproducibility, any future local acquisition must pin the repository HEAD revision above (not the moving `main` name), and record each selected file's own Hub/Xet metadata and SHA-256. The directory commit is evidence of the last change shown for those directories, not a substitute for pinning the repository revision used by the loader.

**Observed directory and schema metadata**
- `verified/hin`: Hugging Face directory page reports 37.3 GB and Parquet shards named `data-0.parquet`, `data-1.parquet`, etc. The rendered page is paginated ("Load more files"), so this review does not claim a complete shard count.
- `verified/eng`: directory page reports 29.9 GB and similarly named Parquet shards. Its rendered listing is also paginated; no complete file inventory is claimed.
- The current dataset card describes the `verified` schema as three string fields: `doc_id`, `type`, and `text`; its split list includes `eng` and `hin`.
- Dataset card declares CC-BY-4.0. The project documentation describes Verified as text from human-verified websites, OCR-extracted PDFs (Internet Archive is identified as a prominent source), and transcribed videos, podcasts, movies, and courses. This confirms a mixed-origin corpus; it does not provide a row-level rights/consent clearance record in the inspected card.

**Operational decision**
- Do not download either full language directory for the first pass: the displayed sizes are approximately 37.3 GB Hindi plus 29.9 GB English.
- Do not infer that a single Parquet shard is a representative or legally cleared sample. A shard-level sample would still require inspection of its row-level `doc_id`/`type` semantics, source traceability, attribution, privacy, and rights.
- The public directory pages expose shard names and approximate sizes, but the web-rendered listing is paginated. A complete machine-readable inventory, per-shard immutable Xet hashes, and row-level provenance have not yet been verified in this review.
- Therefore Sangraha remains **candidate-only**. No production manifest record, local artifact hash, approval, or training action is authorized by this metadata review.

**Primary evidence**
- Current dataset README and schema: https://huggingface.co/datasets/ai4bharat/sangraha/blob/main/README.md
- Hindi verified directory: https://huggingface.co/datasets/ai4bharat/sangraha/tree/main/verified/hin
- English verified directory: https://huggingface.co/datasets/ai4bharat/sangraha/tree/main/verified/eng
- Repository README revision: https://huggingface.co/datasets/ai4bharat/sangraha/commit/8b813c3f62d37b2fa174d68c31e8b35ae2fe85e8
- Verified directory-content revision: https://huggingface.co/datasets/ai4bharat/sangraha/commit/654c02de6fa4cff1e3ade4e5c9242bedc7ad7629
- AI4Bharat source description and curation pipeline: https://github.com/AI4Bharat/IndicLLMSuite


### 2026-12-10 follow-up — one immutable English shard metadata record

A concrete shard metadata page was inspected to replace generic directory-only evidence with one traceable file example:

- Path: `verified/eng/data-27.parquet`
- Directory commit shown by the file page: `654c02de6fa4cff1e3ade4e5c9242bedc7ad7629`
- Reported remote size: 599 MB
- Hugging Face Xet hash: `c570d34fe981ef433fc7a36e7f17863d0f4f7dc2153f6f77fa5d19f3daf14bd0`
- Hub-displayed SHA-256: `5a2f242d0caa3eb8d12edb3449bb033c89ba5a73a0214cf9ece236622b29ba13`
- File page: https://huggingface.co/datasets/ai4bharat/sangraha/blob/main/verified/eng/data-27.parquet

**Hash semantics:** this SHA-256 is the value displayed by Hugging Face for the remote file; it is not a locally recomputed digest. It must not be represented as a local artifact hash or inserted into the production training manifest. The file page shows the same 654c02d content commit as the verified English directory history. For deterministic retrieval, use the full commit SHA recorded above rather than `main`.

This is one metadata sample only. It does not establish the complete English shard inventory, Hindi shard metadata, row-level source provenance, or legal approval. No file was downloaded and no corpus was trained.
