# QUANTUM AI — G09 corpus readiness worklog

**Creator by Bittu Pandit**  
**Review date:** 2026-12-08  
**Status: IN PROGRESS — no corpus approved; no corpus downloaded; no training started.**

## G09 acceptance target

G09 requires lawful Hindi, English and source-code training/evaluation corpora to be identified, pinned to exact revisions/files, reviewed for rights, privacy, consent and quality, hashed, and explicitly approved for the intended use. A public URL, dataset-level license badge, successful download, or SHA-256 hash alone does not satisfy this gate.

The production registry `foundation-model/datasets/manifest.json` remains intentionally empty. Do not add candidate records as approved and do not bypass the manifest checks.

## New candidate findings

### 1. Tatoeba CC0 sentence export — Hindi/English candidate

Official sources:
- Downloads: https://tatoeba.org/en/downloads
- Terms: https://tatoeba.org/en/terms_of_use
- Attribution FAQ: https://en.wiki.tatoeba.org/articles/show/using-the-tatoeba-corpus

The official downloads page distinguishes the general sentence export (CC BY 2.0 France) from a separate CC0 1.0 sentence export. The language list for the CC0 export includes both Hindi and English. The terms state that sentence contributors are responsible for submitted content, translations are generally derivative works, and sentence-level language quality/translation accuracy is not professionally guaranteed.

**Decision: candidate only; not approved.** This is a possible source of separate CC0 English and Hindi monolingual sentences, not a currently established bilingual parallel corpus. Tatoeba's CC0 contribution rules restrict CC0 to original sentences; translation derivatives require separate license treatment. The official 2026-12-05 export index lists the full `sentences_CC0.tar.bz2` at 7,964,404 bytes. The per-language English index lists `eng_sentences_CC0.tsv.bz2` at 1,288,887 bytes and `eng-hin_links.tsv.bz2` at 77,846 bytes; the Hindi index lists `hin_sentences_CC0.tsv.bz2` at 1,288 bytes and `hin-eng_links.tsv.bz2` at 78,074 bytes. These are directory metadata only, not inspected corpus content. A bounded per-language route appears available, but actual rows, archive contents, link semantics and exact checksums remain unverified. Before any use:
1. Obtain only the CC0 export, never silently substitute the general sentences export.
2. Pin the export date/revision and exact filenames; preserve the original compressed file.
3. Inspect the actual Hindi/English row counts, text quality, language identification, duplicates, offensive/PII material and translation/base relationships.
4. Use the CC0 export's documented four-column format (sentence ID, language code, text, last-modified date) as monolingual candidates only. Do not treat `links.tar.bz2` as a license grant. A link is a translation relationship, not proof that both texts are reusable under CC0. Any proposed bilingual pair requires sentence-level provenance and derivative-license review before use.
5. Manually inspect a stratified sample and record the review evidence.
6. Hash the original source and each prepared output. Generated manifest records must remain pending/not_permitted until authorized review.

**Critical license clarification (verified against Tatoeba's CC0 contribution rules on 2026-12-08):** Tatoeba says CC0 is currently available only for original sentences; translations are derivative works and cannot themselves be switched to CC0 under the current implementation. If an original is CC-BY, its derivative translation cannot be CC0. Therefore, the presence of Hindi and English in the CC0 language list does **not** establish a reusable CC0 Hindi-English parallel corpus. The separate links export describes translation relationships, but it does not grant a license to the linked non-CC0 translation. For G09, treat the CC0 Hindi and English sentence files only as separate monolingual candidate pools. Do not emit linked translation pairs for training/evaluation unless the exact original and derivative sentence rights are independently verified and the derivative's applicable license obligations are approved. The current importer filters links to IDs present in the CC0-only sentence input, but that technical filter is not a legal license determination and must not be interpreted as approval of parallel pairs.

The CC0 export's presence does not guarantee that enough Hindi-English translation pairs exist or that those pairs are correct. The official download documentation describes the translation-links file as reciprocal sentence-ID pairs; a preparation tool must treat links as connected groups rather than randomly splitting individual sentences. Tatoeba itself cautions that translation validity and factual accuracy are not guaranteed. It is not a gold-standard reasoning benchmark.

### 2. AI4Bharat Sangraha — previously identified; still not approved

Official sources:
- Dataset card: https://huggingface.co/datasets/ai4bharat/sangraha
- Current Verified directory: https://huggingface.co/datasets/ai4bharat/sangraha/tree/main/verified
- Current English Verified directory: https://huggingface.co/datasets/ai4bharat/sangraha/tree/main/verified/eng
- Paper: https://arxiv.org/abs/2403.06350

The current Hub page declares CC-BY-4.0 and describes separate Verified, Unverified and Synthetic components. The current Verified directory is shown as about 218 GB; the English Verified directory alone is about 29.9 GB. Verified includes web-crawled content, OCR-extracted PDFs and audio/video transcriptions; Unverified derives from existing multilingual corpora; Synthetic includes translated/romanized Wikimedia material.

**Decision: not approved and not suitable for a zero-budget first download.** The dataset-level label does not settle the underlying source-level rights, consent, attribution, privacy or commercial-use questions. Do not switch moving `main` files in place of a previously pinned artifact. Any later probe must pin a new immutable revision and exact file paths, and must separately exclude or approve each component.

### 3. HPLT v2 Hindi — metadata-only candidate

Official source: https://hplt-project.org/datasets/v2.0

The current project page lists Hindi Devanagari as CC0 and reports approximately 109.37 GB for the cleaned Hindi corpus (176.45 GB deduplicated). This is too large for the current zero-budget/mobile-first workflow. The source page's CC0 label is useful candidate evidence, not proof that the exact intended artifact, source composition, privacy profile and intended commercial use have been reviewed.

**Decision: metadata-only; do not download.** Revisit only if a smaller, explicitly documented shard or sample endpoint is available and its provenance and source terms can be checked.

### 4. BigCode The Stack — code corpus candidate

Official source: https://www.bigcode-project.org/docs/about/the-stack/

The project describes The Stack as a multi-terabyte collection of source code from repositories with permissive licenses, and explicitly says that each code item's original license terms still apply. It provides provenance metadata and an opt-out mechanism.

**Decision: not approved; no download.** A permissive-license filter is not a blanket license for the whole corpus. Any future code subset must retain repository identity, exact revision/path, SPDX license, attribution/notice obligations, opt-out status and exact artifact hashes. The full corpus is not feasible for the current budget.

## Candidate disposition matrix

| Track | Candidate | Current disposition | Next evidence needed |
|---|---|---|---|
| Hindi + English text | Tatoeba CC0 export | Candidate only | Pinned export, row/sample audit, translation-family split audit, privacy/quality review |
| Hindi text | Sangraha Verified | Not approved; too large for initial probe | Immutable revision, exact Hindi files, source-level rights and privacy evidence |
| Hindi text | HPLT v2 cleaned | Metadata-only; too large | Small official shard, exact provenance and privacy review |
| Code | BigCode The Stack | Not approved; multi-terabyte | Small provenance-preserving sample, per-repository SPDX and opt-out audit |
| Held-out reasoning | Project-authored benchmark v2 (PR #86) | Draft; not approved | Independent bilingual review, answer verification, contamination check and frozen hash |

## Safe execution sequence

1. **Metadata first:** select only the Tatoeba CC0 export as the first possible small Hindi/English probe. No general CC-BY export and no audio.
2. **Bounded source route discovered; bytes not yet inspected:** the official per-language indexes expose separate English and Hindi CC0 sentence files and language-pair link files. Prefer these smaller files over the full global `links.tar.bz2` (151,097,029 bytes), but verify that each downloaded sentence row is actually present in the CC0-specific file and that links are only used to connect IDs found in those CC0 files. Do not assume a custom sentence-pair export is CC0; the downloads page documents custom exports separately from the CC0 license statement.
3. **Prepare only after source selection:** use a dedicated importer that preserves sentence IDs, language codes, base/translation links and source file hashes; keep related translations in the same deterministic split.
4. **Quality/privacy review:** run schema, language, duplicate and size checks, then manually inspect a stratified sample. Automated checks cannot approve copyright, consent or personal data.
5. **Code track:** prefer a small hand-audited set of project-authored examples for engineering tests while source-level third-party code review remains unresolved. Do not mislabel synthetic fixtures as a real code corpus.
6. **Manifest approval:** only an authorized maintainer may approve the exact artifact after reviewing rights, attribution, privacy/consent, quality, contamination, commercial use and durable evidence. Until then all draft records remain `usage=not_permitted` and `review_status=pending`.
7. **Training:** do not start real training until a manifest record is approved for `usage=train`, `split=train`, includes all required review evidence and its local SHA-256 matches exactly.

## Current evidence and blockers

- Approved training datasets: **0**
- Approved held-out evaluation datasets: **0**
- Source artifact bytes downloaded/inspected in this G09 pass: **0** (attempted direct retrieval was blocked by this execution environment's DNS/network resolution; no partial file was accepted)
- New source hashes: **none**
- Verified source-index metadata: English CC0 file 1,288,887 bytes; Hindi CC0 file 1,288 bytes; English↔Hindi link files 77,846 / 78,074 bytes (all dated 2026-12-05 in the official indexes)
- Verified license clarification: Tatoeba CC0 is currently limited to original sentences; translations are derivative works. Do not assume the links export supplies CC0 parallel pairs.
- Real pretraining runs: **0**
- Training manifest: **empty**
- Candidate added for next bounded investigation: **Tatoeba CC0 Hindi/English sentence export**
- Remaining non-automatable gate: authorized human rights/privacy/consent and quality approval.

This worklog records candidate research only. It does not grant permission, certify legal compliance, approve a dataset, or claim model training.


## 2026-12-08 follow-up — official per-language index inspection

The official [global export index](https://downloads.tatoeba.org/exports/) is dated 2026-12-05 and lists the CC0 archive separately from the general sentence archive. The official [downloads documentation](https://tatoeba.org/en/downloads) states that the general sentence files are CC BY 2.0 FR, while a subset is available under CC0 1.0; its CC0 language list includes English and Hindi. The same documentation defines the links file as sentence-ID/translation-ID pairs and notes reciprocal links.

The official per-language indexes provide a smaller investigation route:
- [English index](https://downloads.tatoeba.org/exports/per_language/eng/): `eng_sentences_CC0.tsv.bz2` — 1,288,887 bytes; `eng-hin_links.tsv.bz2` — 77,846 bytes.
- [Hindi index](https://downloads.tatoeba.org/exports/per_language/hin/): `hin_sentences_CC0.tsv.bz2` — 1,288 bytes; `hin-eng_links.tsv.bz2` — 78,074 bytes.
- The global `links.tar.bz2` is 151,097,029 bytes, so the language-pair link exports are materially smaller.

**Important limitation:** these are verified directory listings and file sizes only. An attempt to retrieve the compressed English CC0 file from this execution environment failed at DNS resolution. No bytes were received, no checksum was computed, and no sample rows or actual translation links were inspected. The tiny Hindi CC0 file size is a potential corpus-coverage concern, not a verified row count. Keep Tatoeba as candidate-only until the actual pinned files are obtained and audited. Do not start training or populate the production manifest.


## 2026-12-08 license clarification — do not infer CC0 for translations

Tatoeba's official [CC0 contribution guidance](https://en.wiki.tatoeba.org/articles/show/cc0-contributions) says contributors' sentences are CC BY 2.0 by default, CC0 access is separately enabled, and CC0 currently applies only to original sentences authored by the contributor. Translations are derivative works; a translation of a CC-BY original cannot be CC0. The official [downloads page](https://tatoeba.org/en/downloads) describes the CC0 sentence export and the links file separately, but the links file is only a relationship map, not a license grant.

**G09 consequence:** Hindi and English CC0 entries can be investigated as separate monolingual source pools. Do not label Tatoeba as an approved CC0 Hindi-English parallel corpus and do not use translation links as parallel training/evaluation examples unless the exact source and derivative license for each pair is independently established and approved. The importer’s ID-intersection filter is a data-integrity safeguard only; it is not legal clearance. Keep every generated record pending and not permitted.


## 2026-12-08 follow-up — evaluate IIT Bombay and smaller-license alternatives

### IIT Bombay English-Hindi Parallel Corpus (CFILT)

Official sources:
- Corpus page: https://www.cfilt.iitb.ac.in/iitb_parallel/
- CFILT resources and usage notice: https://www.cfilt.iitb.ac.in/download_new.html
- OPUS mirror metadata: https://opus.nlpl.eu/datasets/IITB

The official CFILT page describes version 3.1 (December 2021), with 1,659,082 parallel training segments and a separate 520-segment development set and 2,507-segment test set. The official resources page says these resources are freely available for research purposes only. The OPUS IITB v2.0 record states CC BY-NC 4.0 and cautions that compiled source corpora retain their own licenses; the corpus provider also disclaims ownership of the underlying texts.

**Decision: reject for QUANTUM AI production training unless written commercial-use permission and source-level rights are obtained.** Its size is attractive, but “research purposes only” and CC BY-NC are incompatible with treating it as commercially cleared training data. Public download availability is not permission for commercial product training. Its composite sources also require per-source review. No files were downloaded and no hash or sample audit was performed.

### HindEnCorp / HindMonoCorp

Official source: https://ufal.mff.cuni.cz/hindencorp

The provider describes HindEnCorp as freely available for non-commercial research purposes. **Decision: reject for commercial-use training absent written permission.** No download attempted.

### Current bounded decision

- Do not use IITB, HindEnCorp, or other explicitly non-commercial research corpora for QUANTUM AI production training on the basis of public availability alone.
- Keep HPLT Hindi as metadata-only until a genuinely small official shard, exact provenance and source-level terms are verified; the currently documented Hindi corpus remains too large for the ₹0 / phone-first workflow.
- Tatoeba remains candidate-only: its CC0 Hindi file index is extremely small and actual bytes have not been inspected; linked translations are not automatically CC0.
- **No legally cleared, downloaded, hashed, privacy-reviewed training corpus has been identified in this pass.** The production manifest remains empty. This is a real blocker, not a CI failure.
- Next permitted work is to identify a small, explicit commercial-use-compatible source or obtain written permission; then pin the exact artifact, inspect rows, run quality/privacy review, calculate SHA-256 and request authorized approval. Only after that may the manifest authorize real training.


## 2026-12-08 follow-up — newer CC-BY corpus leads

### NVIDIA Nemotron-Pretraining-Indic-CC-v1 / Specialized-v1

Candidate dataset card: https://huggingface.co/datasets/nvidia/Nemotron-Pretraining-Indic-CC-v1
Specialized candidate card: https://huggingface.co/datasets/nvidia/Nemotron-Pretraining-Indic-Specialized-v1

Search-indexed card material describes an Indic pretraining collection with Hindi and English coverage and CC-BY-4.0-labelled records/configurations. The companion Specialized-v1 dataset describes translated/synthetic Indic text generated from selected English source data, with automated quality evaluation. This is a promising lead, not blanket clearance: the two repositories are distinct; records carry source/license metadata; each selected configuration and each source-license value must be audited. The Specialized dataset may have model-generated content and inherited source rights; do not assume the repository-level card licenses every underlying source or output. No file was downloaded, no exact revision pinned, no Parquet row inspected, and no hash computed in this pass.

Decision: investigate metadata and exact source-level license fields only; do not add to manifest or train yet. First inspect immutable revisions, available Hindi/English configurations, per-record source repository, source license, provenance, data-generation method, privacy/PII fields, and commercial-use terms. Select only records whose source license and attribution obligations are explicit and compatible with intended QUANTUM AI use. Exclude ambiguous or non-commercial records. This is the most promising newly discovered lead, but not an approved corpus.

### COMI-LINGUA (LingoIITGN)

Candidate card: https://huggingface.co/datasets/LingoIITGN/COMI-LINGUA
The card labels the dataset CC BY 4.0 and describes a Hindi/English code-mixing corpus. It may help a narrow Hinglish capability, but the card/source provenance and exact artifact revision still require inspection. It is not a general Hindi-English parallel corpus and must not be used to claim broad Hindi-English coverage. No download or row-level audit performed.

Decision: secondary candidate only; investigate its source records and attribution. A top-level CC BY 4.0 badge alone is not enough to approve a compilation containing upstream material.

### Sangraha license distinction

The current public card carries a CC BY 4.0 repository label, but its own description separates Verified, Unverified and Synthetic data, and describes scraped websites, OCR PDFs, audio/video transcriptions, existing corpora and translated Wikimedia. The repository-level badge does not by itself settle source-level rights, privacy, consent or attribution for every component. Keep it unapproved pending component-level evidence; do not infer that the entire English Verified directory or any Hindi shard is commercially cleared solely from the badge.

### Updated decision

- Highest-priority next investigation: NVIDIA Nemotron-Pretraining-Indic-CC-v1 and its source-license metadata, pinned to immutable revision; keep Specialized-v1 separate.
- Secondary narrow candidate: COMI-LINGUA CC BY 4.0, only for code-mixed Hindi/English after provenance review.
- Sangraha remains unapproved pending source-level review despite the repository CC BY 4.0 label.
- No source bytes or rows have been received in this pass. No artifact hashes exist. Production manifest remains empty and real training remains blocked.


## 2026-12-08 deeper inspection — NVIDIA Indic corpus terms and hard blockers

The official Hugging Face dataset cards were opened and their detailed terms inspected:
- Indic-CC-v1: https://huggingface.co/datasets/nvidia/Nemotron-Pretraining-Indic-CC-v1
- Indic-Specialized-v1: https://huggingface.co/datasets/nvidia/Nemotron-Pretraining-Indic-Specialized-v1

### Indic-CC-v1: not a simple CC-BY corpus

The repository uses a gated NVIDIA Data Agreement for Model Training (dated 2025-12-19), not a blanket CC-BY license. Its records derive from NVIDIA Nemotron-CC-v2, Nemotron-CC-v2.1 and HuggingFaceFW/finepdfs-edu. The card says the applicable terms depend on each source-derived component and preserves source fields; it also says source revisions are not pinned. The finepdfs-edu component has additional ODC Attribution terms. Therefore this candidate requires acceptance/review of the actual agreement, exact record-level source filtering, immutable source revisions and attribution/ODC compliance. No agreement has been accepted on the user's behalf. No download or training authorized.

### Indic-Specialized-v1: possible bounded source-filtered subset, not approved

The detailed card states that this collection is commercially usable subject to source-specific terms. For Specialized-v1, most components are CC BY 4.0, but Nemotron-Pretraining-Wiki-Rewrite and Nemotron-Pretraining-Scientific-Coding are CC BY-SA 4.0 plus GFDL. The separate Specialized-v1.1 source is CC BY 4.0. Every record carries source_repo, source_config, subset_key, tier, source_file and license. However, the card explicitly says source revisions are not pinned; source-derived obligations vary by component; the full collection is 351 GB; and the dataset contains synthetic content produced by several model families. If used to train a distributed model, Qwen, DeepSeek and Phi model-license obligations may apply. Automated translation scores are not human validation, and source privacy/license risks can propagate.

**Decision:** do not use the full collection. A future investigation may isolate a small Hindi native-script configuration and only records whose exact source-derived component is confirmed CC BY 4.0, excluding CC BY-SA/GFDL and all ambiguous rows. Before approval, pin the immutable dataset commit and source revisions, read the complete applicable license/model terms, inspect exact Parquet rows and provenance, check privacy/PII and quality with bilingual human sampling, preserve attribution, and calculate exact artifact hashes. No source bytes or rows have yet been downloaded or inspected; no hash exists.

### COMI-LINGUA: scope and safety caveat

The official card confirms CC BY 4.0, Hindi/English code-mixing, six task configurations (LID, MLI, POS, NER, TN, MT), and manual annotation by three annotators. It calls itself a research preview with limited safety measures. It is a narrow Hinglish/code-mixing resource, not a general pretraining corpus. Its revision, raw data files, attribution chain, personal-data profile and redistribution obligations still require review. No download or row-level audit performed.

### Current G09 status (unchanged)

- Production training manifest: empty.
- Approved train/evaluation corpora: zero.
- Actual source artifacts downloaded/inspected: zero.
- Exact artifact SHA-256 hashes: zero.
- Real pretraining/fine-tuning runs: zero.
- Best next bounded technical investigation: a small, source-filtered Hindi native-script shard from Indic-Specialized-v1, only after pinning an immutable revision and reviewing model/source terms; alternatively seek written clearance for Indic-CC-v1 agreement components. COMI-LINGUA is only a separate narrow Hinglish task candidate.
- This metadata research does not constitute legal advice or authorized dataset approval. Do not start real training until the authorized maintainer approves exact artifacts and manifest evidence.


## 2026-12-08 implementation — audit-only NVIDIA Hindi shard inspector

Added:
- `foundation-model/datasets/audit_nemotron_indic_shard.py`
- `foundation-model/datasets/test_audit_nemotron_indic_shard.py`

The inspector accepts only a local Parquet artifact, requires a full 40-character lowercase immutable Hub commit SHA, and currently restricts the first bounded pass to `hi-Deva-IN`. It checks for the row-level provenance/license fields documented by the dataset card, counts license/source/subset values, flags missing provenance, wrong-language rows and empty text, and computes SHA-256 for the exact local file. It does not print corpus text, download data, create a manifest entry, classify a dataset as legally approved, or launch training. Its output is explicitly `AUDIT_ONLY_NOT_APPROVED`, with training permission false and source-revision/model-license/privacy/human-review caveats.

Added four unit tests for immutable revision shape, row aggregation, mixed/missing source-license metadata, and language/text anomalies. These tests have been committed but **have not yet been observed passing in GitHub Actions**. The latest created commit SHA is `ff4ce4e454cc04e1c9a539060086dd4051a5a5d2`; GitHub currently returns no workflow runs for either push or pull_request event on that commit. Do not report CI as passed until a run appears and succeeds.

The NVIDIA card's row-level fields make this bounded audit technically feasible, but its source revisions remain unpinned by the card. A commit pin for the Indic wrapper repository does not retroactively pin the underlying source repositories or model checkpoints. The audit report therefore records that source revisions and model-license review remain outstanding. No Parquet artifact, source rows, or SHA-256 have been obtained in this pass. Production manifest remains empty; real training remains blocked.


## 2026-12-08 follow-up — exact Hindi configuration and schema verification

A further indexed inspection of the NVIDIA Indic Specialized-v1 dataset card exposed the published 21-column Parquet schema and exact Hindi configuration:
- Config: `hi-Deva-IN` (Devanagari); separate `hi-Latn-IN` is not the same sample set.
- Card reports 12,041,387 Hindi Devanagari rows, about 13.9B output tokens and about 17.4 GB stored Parquet across 12 shards. This is far beyond a small ₹0/phone-first download; no shard has been downloaded.
- Layout is `data/hi-Deva-IN/train-*.parquet`; row fields include `uuid`, `text`, `language_code`, `source_text`, `metadata`, `_source_repo`, `_source_config`, `_subset_key`, `_tier`, `_source_file`, `license`, and `source_uuid` (plus intermediate/evaluation fields).
- The card says records are translated outputs from Specialized-v1 / Specialized-v1.1 sources, and explicitly says the immutable source revisions are not pinned. A wrapper dataset commit alone therefore cannot establish which exact upstream source/model revisions produced the text.
- The card describes automated translation and quality scoring; scores are not human-validated labels. It also documents source-specific CC BY 4.0 versus CC BY-SA 4.0/GFDL conditions and model-license obligations. A per-row `license` field is necessary evidence but does not independently settle source rights or model obligations.

Corrected the audit utility to match the published Indic schema: it now requires the published provenance fields including `uuid`, `source_text`, `metadata`, and `source_uuid`; reports row-level license/source/subset counts; extracts only model identifiers from structured metadata; and never emits source or target text. Updated tests cover model lineage and empty source/target text. The tool remains audit-only and will reject a missing schema field.

Latest follow-up commits: `524d640` (schema-aligned inspector) and `493d37f` (updated tests). These commits have not yet been observed passing CI. The official dataset card / repository file listing did not provide a verified, immutable individual Hindi shard URL plus its exact commit in this investigation; no download, local file, row inspection, or local SHA-256 exists. The candidate is technically identifiable but not yet practically or legally cleared for training.


## 2026-12-08 CI verification and bounded Hindi ASR candidate

### Latest-head CI verification

The latest head at the time of this check was `e6eb9c2a1a41399d2abb8d9676879a32e40be3ef`. GitHub Actions now reports both PR-triggered workflows completed successfully on that exact commit:
- Foundation Model Lab CI run [#196](https://github.com/egalego-sudo/Quantum-AI/actions/runs/47933156053): job `python-tests` succeeded. The successful job includes the production manifest validation step and the full `unittest discover -s foundation-model -p 'test_*.py' -v` step, along with installation of CPU PyTorch and PyArrow.
- Agent Engine Tests run [#261](https://github.com/egalego-sudo/Quantum-AI/actions/runs/47933156239): job `agent-engine-tests` succeeded.

This supersedes the earlier note that no workflow run had yet appeared for the inspector commits. These results verify the committed Python test suite and agent-engine contract checks at the stated head. They do not establish a real-corpus training run, dataset approval, or production model quality. The PR remains open and draft.

### New narrow candidate: Hindi ASR evaluation / adaptation only

Candidate card: https://huggingface.co/datasets/dhruvkys/hi-asr-1k

The currently indexed dataset card describes approximately 2,000 Hindi Devanagari read-speech utterances derived from Mozilla Common Voice Hindi, with 1,000 train and 1,000 test clips. It reports CC0-1.0, inherited from Common Voice, and a total hosted size of approximately 324 MB. The card identifies the task as automatic speech recognition (audio-to-text), not general text-model pretraining. It also warns that the training metadata file contains a 9,000-transcript reference superset while only 1,000 corresponding train audio clips ship; the test metadata is tab-separated despite one filename ending in .csv, and the dataset viewer currently fails to parse split metadata.

**Decision: candidate only for a separate bounded ASR evaluation/adaptation track; not a general Hindi language-model corpus and not approved.** The dataset card's CC0 claim is promising, but the exact immutable repository revision, original Common Voice release/source lineage, file list, clip/transcript correspondence, speaker split leakage, privacy/consent evidence, and actual per-file hashes have not been verified. Its 324 MB footprint is also not a trivial phone-first download. Do not add it to the language-model training manifest or use its audio for voice cloning. Before any ASR use, pin an immutable revision, inspect the exact train/test files and metadata, verify upstream Common Voice licensing and consent terms for the relevant release, check speaker overlap/leakage and transcript quality, review privacy, and hash the selected files.

Official card evidence currently available: https://huggingface.co/datasets/dhruvkys/hi-asr-1k. Card lines describe the task and splits, the Common Voice source, the CC0-1.0 claim, the metadata caveat, and the small-scale/domain limitations. No bytes or rows have been downloaded in this pass; no local checksum exists.

### Updated disposition

- Latest-head Foundation Model Lab CI and Agent Engine Tests: **both passed** (runs #196 and #261).
- Production training manifest: still empty.
- Approved general Hindi/English language-model training corpora: zero.
- Approved ASR datasets: zero; `hi-asr-1k` is a candidate only.
- Source artifacts downloaded/inspected in this pass: zero.
- New artifact SHA-256 hashes: zero.
- Real corpus pretraining/fine-tuning: zero.
- Synthetic smoke training remains an engineering smoke test only.
- PR #87 remains open, draft, and unmerged.


### Job-log detail for successful Foundation Model Lab CI run #196

The completed `python-tests` job log was inspected, not just the green status:
- The suite reported **98 tests run in 2.746 seconds — OK**.
- Both `test_smoke_step_limit_is_bounded` and `test_tiny_training_updates_weights_and_round_trips_checkpoint` passed.
- The synthetic smoke path executed two CPU steps, reported finite train/validation losses, saved a temporary checkpoint, and completed the restricted checkpoint round-trip test. The temporary checkpoint path was under the runner's temporary directory.
- Production manifest validation also completed successfully before test discovery.

This confirms the engineering smoke-training path and current Python tests at commit `e6eb9c2a1a41399d2abb8d9676879a32e40be3ef`. It does not establish any real-data training, persistent model artifact, or trained Hindi assistant. The subsequent worklog-only commit `2b1749962b8d0133a6b885d02f19a2f010f04520` had no workflow run visible at the time of the next check; this follow-up documentation commit also needs its own Actions result before the new PR head can be called green.


## 2026-12-08 consolidated follow-up — pinned Hindi ASR mirror and audit tooling

### Immutable snapshot and official source-policy check

- Pinned the currently displayed Hugging Face mirror snapshot to commit `46992089b3da520258998070658f72e43c4d8be6`: https://huggingface.co/datasets/dhruvkys/hi-asr-1k/tree/46992089b3da520258998070658f72e43c4d8be6
- The repository page reports 324 MB total; the train directory reports 284 MB and test 39.7 MB. The train clips directory reports 256 MB. These are repository UI size figures, not locally verified byte counts or checksums.
- At that exact snapshot, the train directory contains `clips/` and `metadata.tsv` (the metadata file is shown as 1.32 MB); the test directory contains `clips/`, `audio/`, `metadata.csv` (144 kB) and `metadata.tsv` (30.2 kB). The dataset card says `metadata.csv` is actually tab-separated.
- Critical mismatch retained in the card: `train/metadata.tsv` lists 9,000 transcript references while only 1,000 matching train audio clips are shipped. Therefore 8,000 transcript-only references must not be treated as audio training/evaluation examples. The exact matching rows must be established from the downloaded immutable snapshot.
- Mozilla's current official Common Voice documentation states that language datasets are CC0 and that, as of Common Voice 23.0, datasets are distributed through Mozilla Data Collective. Its rights page says contributed sentences and recordings are released under CC0 and instructs users not to attempt to determine speaker identity. The mirror card does not identify the exact upstream Common Voice release from which its subset was curated. Thus the upstream policy supports the CC0 claim in general, but the mirror's precise source release and chain of custody still require verification. No legal or privacy approval is claimed.

### Added audit-only tooling

Added:
- `foundation-model/datasets/audit_common_voice_asr_subset.py`
- `foundation-model/datasets/test_audit_common_voice_asr_subset.py`
- Usage and safeguards in `foundation-model/datasets/README.md`.

The inspector requires a full immutable 40-character revision, audits only the train/test clip folders and metadata mapping, validates safe relative paths, detects duplicate references, blank transcripts, missing/empty audio, and unreferenced MP3s, hashes each matched MP3 and produces a deterministic per-split aggregate hash. It checks speaker overlap only if non-empty `client_id` values are present in both splits; absent/empty speaker IDs are explicitly reported as not assessable, never as a clean split. It emits no transcript/audio contents and never approves or adds a manifest entry. It distinguishes the task as Hindi ASR only, not general language-model pretraining.

Seven synthetic fixture tests cover hashing/non-approval, speaker overlap, empty speaker metadata, missing/unreferenced audio, tab-delimited metadata with a .csv suffix, immutable revision enforcement, and path traversal. **These newly added tests have not yet been run in GitHub Actions or in a local checkout in this environment.** The current environment could not resolve github.com for a local clone, and the GitHub connector exposes no workflow-dispatch action. Earlier successful CI (#196/#261) predates these latest commits and cannot be used to claim the new tests passed.

### Current decision and hard gates

- Hindi ASR mirror is pinned to a snapshot and now has a reproducible local audit procedure.
- No dataset bytes have been downloaded in this execution; no actual clip/metadata mapping, audio integrity, speaker leakage, or per-file SHA-256 has been verified.
- The mirror remains **candidate only**. No ASR training/evaluation manifest entry has been added.
- Its CC0 declaration and general Common Voice CC0 policy are encouraging, but exact upstream release/source lineage, contributor consent/privacy evidence for this mirror, and speaker split integrity remain unverified.
- The 9,000-row train metadata superset is a concrete integrity caveat; only rows mapping to actual clip files can be considered, and only after exact snapshot audit.
- No general Hindi/English LM corpus has been approved. The production manifest remains empty. No real ASR or language-model training has started.
- PR #87 remains draft and unmerged. The newest implementation/documentation commits require CI verification before the PR head can be called green.


### Follow-up hardening after review of the ASR audit logic

- Corrected speaker-split reporting: if a `client_id` column exists but IDs are blank in either split, the result is now `not_assessable_client_ids_empty_in_one_or_both_splits`, not a false clean-split result.
- Distinguished transcript metadata rows without a bundled audio file from zero-byte audio files. This matters for the documented 9,000-row train metadata superset: unmatched rows are now reported as review warnings and cannot be treated as audio examples; zero-byte audio, duplicate paths, blank transcripts, and unreferenced MP3s remain structural findings.
- Added a regression test for blank speaker IDs and aligned the metadata-without-audio assertion.
- Latest audit code commits: `57b9182b231ea49acd993f5ab88b4c9f9c806d7b` (speaker-ID safety), `e6181510b9a9737eba1bb13120a3c4a83d6d74a9` (metadata/audio distinction), `57afb001e2815c95876aa166b8df7ff592115e4c` (test alignment).
- The six new audit test methods remain unexecuted in this environment; latest PR head `57afb001e2815c95876aa166b8df7ff592115e4c` has no visible Actions runs/status checks yet.


### Final ASR metadata-parser regression

Added a seventh test confirming that the pinned mirror's `test/metadata.csv` is parsed as tab-separated data, matching the dataset card's explicit note. Removed an unused import from the auditor. Latest test/code commits: `a102e34a119def812ecf4c3089ba2c2d58c8701f` and `8dd37980118aa50cb1df6a7938321fcd6697f0b1`. These tests remain unexecuted until a CI run is available.


### Dual-evidence review (2026-12-08, latest Actions and upstream rights)

**CI evidence on commit `42292a4bea72ddd0f50d9789073957fcf4d96f35`:**
- Foundation Model Lab CI run #208: `failure` (run ID `47934264585`); its `python-tests` job ran 105 tests and reported 2 failures plus 1 error, all in the new Common Voice ASR audit regression tests.
- Root causes from the job log: the blank-speaker fixture wrote literal backslash sequences instead of TSV tabs/newlines; the missing-audio fixture retained the original fixture MP3 and therefore correctly counted two unreferenced files; and the test expected an obsolete speaker-status string.
- Agent Engine Tests run #273: `success` (run ID `47934264599`).
- Corrected the three ASR test-fixture/assertion issues in commit `caa3041e944e8be86e447baf8b3966e2e75e85f8`. This is a code correction, **not a passing test result**. No Actions run is currently visible for this corrected commit; the current PR head must not be called green until a fresh run passes.

**Upstream dataset-rights evidence:**
- Mozilla Common Voice documentation says language datasets are released under CC0; its privacy/rights page says contributor email is not public, optional demographic attributes may be associated with individual audio clips for analysis, and users must not attempt to identify speakers.
- Mozilla's current Common Voice legal terms (effective 2025-10-31) say current datasets are made available exclusively through Mozilla Data Collective and ask users not to post, distribute, or mirror Common Voice datasets on other platforms/services.
- Mozilla Data Collective's indexed catalog lists official Common Voice Scripted Speech 27.0 Hindi as CC0-1.0, ASR/MP3, 546.57 MB.
- The third-party `dhruvkys/hi-asr-1k` card claims CC0 and says it derives from Common Voice, but it does not identify the exact upstream release. It is a re-hosted mirror, and its release-level lineage, contributor/privacy handling, and compliance with Mozilla's current distribution terms are not independently established here. Therefore the mirror is **not approved** as a production corpus merely because its card says CC0.
- Preferred lawful source candidate for further review is the official Mozilla Data Collective Hindi release, pinned to its exact downloadable version and then audited locally. The official release's listed size is not phone-light (546.57 MB); no files were downloaded and no audio hashes/row mappings have been produced in this environment.
- CC0 is meaningful license evidence, but it does not replace source/version pinning, exact-file integrity checks, privacy/consent review, speaker-split validation, and human transcript-quality review.

**Decision:** production dataset manifest remains empty; no real training or evaluation is authorized or started. PR #87 remains draft and unmerged.

### Official Common Voice 27.0 Hindi source decision (2026-12-08)

The official Mozilla Data Collective catalogue lists **Common Voice Scripted Speech 27.0 - Hindi** as locale `hi`, task ASR, MP3, license CC0-1.0, listed size **546.57 MB**. Mozilla's release announcement confirms Scripted Speech v27.0 was released on 2026-09-18. The current Mozilla terms (effective 2025-10-31) say the datasets are available exclusively through Mozilla Data Collective and request that users do not mirror or redistribute them elsewhere. Mozilla documentation also prohibits attempts to identify speakers.

This resolves the source choice: the official MDC v27.0 Hindi release is the preferred candidate for a future local audit; the third-party `dhruvkys/hi-asr-1k` mirror is not the preferred acquisition path. This does **not** yet authorize model training. The exact MDC dataset ID/version artifact, downloadable archive SHA-256, metadata schema, split speaker information, and human transcript-quality checks still need to be captured from the authenticated official download. No archive has been downloaded in this environment.

References:
- Mozilla Data Collective catalogue: https://commonvoice.mozilla.org/dav/datasets
- Mozilla Scripted Speech v27.0 release announcement: https://discourse.mozilla.org/t/common-voice-scripted-speech-v27-0-and-spontaneous-speech-v5-0-released/149490
- Mozilla current dataset access and data-format docs: https://common-voice.github.io/common-voice-docs/en/datasets/
- Mozilla legal terms effective 2025-10-31: https://commonvoice.mozilla.org/terms/en.html

### CI repair follow-up

The three failures from run #208 were corrected in the ASR audit test file. A second inspection caught and corrected a fixture-escaping issue in the blank-`client_id` test; the latest verified test source now contains actual tab/newline separators. Latest test commit: `9442bf475764cb95ee0ce9c462f5b1579313f225`. The latest PR head remains unverified until the Foundation Model Lab CI runs against it and passes.

### Official MDC archive auditor implementation (2026-12-08)

Added `audit_mdc_common_voice_release.py` and seven synthetic regression tests
for the official Common Voice release layout (train/dev/test TSV plus clips).
The auditor computes the exact archive SHA-256 and per-clip hashes; compares an
official SHA-256 when supplied; checks required TSV fields, missing/zero-byte
audio, duplicate paths, blank transcripts, and speaker overlap across all
three splits; and rejects symlinked archive, metadata, clips directory, and
clip files. It does not emit transcript/audio content, does not approve data,
and cannot authorize training/evaluation.

Official Common Voice's dataset documentation describes the v27 archive
layout and split metadata fields; Mozilla says train/dev/test are speaker-
separated. MDC's API documentation states that actual dataset download
creation is authenticated and requires prior account/profile/terms access
requirements, while public catalog metadata is unauthenticated. Therefore no
download has been attempted with fabricated credentials, no dataset ID or
checksum has been guessed, and no archive is present in the workspace.

References:
- https://github.com/common-voice/cv-dataset/blob/main/datasets/scripted-speech/README.md
- https://common-voice.github.io/common-voice-docs/en/datasets/
- https://mozilladatacollective.com/api-reference/docs

Current gate: official artifact acquisition and exact MDC dataset ID/checksum
are still outstanding; manifest remains empty; no real ASR training has begun.
The new tests must pass on the updated PR head before this code change is
considered CI-verified.

### CI request for official MDC auditor (2026-12-08)

The official-release auditor and its regression tests are committed on the PR branch. A fresh Foundation Model Lab CI run is required for the new tests. The repository workflow supports pull-request and manual dispatch, but the connected GitHub actions available in this session do not expose workflow dispatch. A `request-checks: true` commit trailer is included below to request the checks through the repository's configured check-request mechanism. Until a run for the resulting head completes successfully, these new tests remain **not CI-verified**.

### MDC audit safety follow-up

The official-release auditor now rejects symlinks for the source archive, split metadata, clips directory, and individual MP3 files. Its synthetic test suite now contains ten cases covering archive hashing/checksum comparison, three-way speaker overlap, missing speaker IDs, missing audio, duplicate references, blank transcripts, path traversal, symlink rejection, and source identity/locale gates. These tests are committed but still require a fresh GitHub Actions run on the current head; previous CI success does not verify them.


### Privacy and filesystem hardening follow-up (2026-12-09)

A final review of the official MDC audit report found that speaker-overlap
examples included raw `client_id` values. Although these are pseudonymous
dataset identifiers, emitting them was unnecessary for the required split
integrity result. The report now records only the overlapping split pairs and
does not serialize speaker IDs. The auditor also rejects a symlinked locale
root before path resolution, closing a root-path symlink gap.

Two regression assertions were added: (1) overlapping speaker IDs are absent
from serialized audit JSON while the three overlapping split pairs remain
visible; (2) a symlinked locale root is rejected. The README documents the
privacy-safe report behavior.

Commits:
- `888dc00d581765ff43798e288f44033a6e4d988a` — auditor hardening.
- `d91464b8e60586c7f25f49191e85dcac4082878f` — regression tests.
- `33096488c7b5a08e168391ae840a4299a7616abd` — README guidance.

The prior CI pass on `df64ce7` does not verify these later changes. A fresh
Foundation Model Lab CI and Agent Engine Tests run is required for the current
branch head. The official MDC archive remains unavailable in this workspace;
manifest stays empty; no real training or evaluation is permitted or started.


### Duplicate-row speaker leakage regression (2026-12-09)

A further review found that the auditor previously skipped all metadata on a
duplicate clip-path row before collecting its `client_id`. A malformed TSV
could therefore hide a speaker appearing in another split if that speaker ID
occurred only on a duplicate-path row. The auditor now counts transcript and
speaker metadata for every row before duplicate-path handling. A regression
test reproduces the cross-split overlap and confirms that the duplicate is
reported, the split-pair overlap is detected, and the raw speaker ID is not
serialized in the report.

The follow-up source and test changes are committed on this branch. They
require fresh CI on the resulting branch head before they are considered
verified. The official MDC archive is still not present; the production
manifest remains empty; no real training/evaluation is authorized or started.


### Final CI verification of duplicate-row leakage fix (2026-12-09)

The source and regression-test changes are verified on commit
`429d6a49a4b42d45bda2cf672b1cc85491a4898a`:

- Foundation Model Lab CI run [#48327775870](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48327775870): **PASS**. Manifest validation passed; **117 Python tests passed, 0 failed**.
- Agent Engine Tests run [#48327775872](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48327775872): **PASS**. **14 tests passed, 0 failed**.
- The duplicate-metadata-row regression is included in the 117-test run.
- Only non-fatal upstream deprecation warnings were reported for PyTorch/JIT and GitHub Actions Node runtimes.

The PR remains Draft and unmerged. The production manifest is still empty.
No real corpus archive has been obtained, no human rights/privacy/quality
approval has been recorded, and no real corpus training has started. Passing
synthetic tests validates the software checks; it does not validate an
unavailable third-party dataset artifact.


### Source feasibility re-check (2026-12-09)

A second pass compared the remaining small/large Hindi-English leads against
the project's ₹0 and phone-first constraints:

- **Tatoeba CC0 Hindi:** the official per-language export index dated
  2026-12-05 lists `hin_sentences_CC0.tsv.bz2` at only **1,288 bytes**;
  the English CC0 file is 1,288,887 bytes. These are compressed file sizes,
  not row counts. The Hindi payload is too small to assume useful coverage;
  the compressed file could not be opened through the available retrieval
  path, so no rows or checksum are claimed. Keep it candidate-only.
- **NVIDIA Nemotron Indic CC v1:** the official dataset card describes
  34 language-script configurations and about **8.65 TiB** of Parquet data
  overall. It is synthetic/translated from selected English sources; source
  membership varies by configuration and is recorded per row. The card says
  the applicable terms vary by source-derived component and are provided
  through NVIDIA's Data Agreement for Model Training; source revisions are
  not pinned. The repository-level commercial-use statement is therefore
  not a blanket clearance for every record. Do not download the full corpus,
  infer permission from its headline label, or accept the gated agreement
  on the user's behalf. The existing Hindi shard auditor remains an
  evidence collector only.
- **Practical disposition:** no currently verified candidate satisfies all
  of small artifact size, accessible exact bytes, pinned provenance,
  source-level commercial-use permission, and human privacy/quality review.
  Do not fill the manifest or train merely to make the project appear
  complete. A user-authorized, personally obtained source artifact or a
  genuinely small, explicitly reusable source is still required.

The official Tatoeba per-language index and NVIDIA dataset card were inspected
for this feasibility note. Their metadata does not replace local artifact
inspection or legal review.


## 2026-12-09 Tatoeba importer safety and provenance hardening

A source-level review of `prepare_tatoeba_cc0.py` found that an output path
could alias and overwrite one of the downloaded input files. The importer now
rejects symlinked inputs/outputs, non-regular inputs, identical input files,
and output paths that resolve to or alias either source input. Regression tests
verify that source bytes remain unchanged when an input is selected as output.

The importer now computes and embeds the SHA-256 and filename of both supplied
source artifacts (`sentences_CC0` and `links`) in each draft record and in its
summary. It also rejects duplicate sentence IDs even when the first occurrence
is in a non-target language row. These hashes establish byte identity only:
they do not prove Tatoeba origin, export date, license, consent, or rights.
The operator-supplied source provenance remains unverified until the exact
official export is independently obtained and checked.

Eight Tatoeba importer regression tests cover language filtering, duplicate IDs,
malformed rows, split-only link handling, source artifact hashes, output/input
collision protection, symlink rejection, and exclusion of link targets absent
from the supplied CC0 sentence file. The source and tests were committed as
`b994ed08e46944d63cdb2a9e0a1b348fc45e3d6b` and
`514ed9e6db46bf42f30ac4f52c1376b2b3f60dc7`.

CI on commit `514ed9e6`:
- Foundation Model Lab CI run [#48330799860](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48330799860): **PASS**.
- Agent Engine Tests run [#48330800020](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48330800020): **PASS**.

A follow-up wording correction on commit `b7bcbeb0ddbbd8c73416939012d29a3055dfe0c0`
makes explicit that the importer cannot independently verify whether the
operator-supplied file is genuinely the CC0 export. The functional changes
above passed both workflows; the final documentation/docstring-only head must
still receive its own CI confirmation before being called fully verified.

No Tatoeba source artifact has been downloaded or inspected. The production
manifest remains empty; no training or evaluation is permitted or started.

### ASR/MDC audit input and report-output hardening (2026-12-09)

The Hindi ASR snapshot auditor now rejects symlinks at the snapshot root, split
directories, metadata files, clips directories, and individual audio paths.
Path-traversal checks remain in place. Synthetic regression coverage includes
these symlink cases.

Both the Hindi ASR auditor and official Mozilla Data Collective Common Voice
auditor now create report files exclusively (`open("x")`) rather than
overwriting an existing report. This protects a prior audit result from
accidental clobbering. Each auditor has a regression test that writes sentinel
bytes, expects `FileExistsError`, and verifies the bytes remain unchanged.

Verification on commit `0390e8690103abbf78150d77031743164ffa0d02`:
- Foundation Model Lab CI run [#252](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48333301916): **PASS**. Manifest validation and all 124 Python tests passed; both report no-overwrite regression tests and the ASR symlink regression test are included.
- Agent Engine Tests run [#329](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48333301848): **PASS**, 14/14.
- This verifies the code and synthetic tests only. No third-party dataset bytes were downloaded or audited; no data rights, consent, privacy, or quality approval is claimed.

The production manifest remains empty. No real corpus training has started.
PR #87 remains Draft and unmerged.

### NVIDIA Indic Parquet artifact identity hardening (2026-12-09)

The local Parquet inspector previously hashed the path after reading rows through
a separate path-based Parquet open. If the file changed during the audit, the
reported digest could describe different bytes from those inspected.

The inspector now:
- rejects symlink and non-regular artifact paths;
- opens the artifact once, using `O_NOFOLLOW` where supported;
- computes the digest and parses Parquet through the same open file descriptor;
- checks file identity, size, modification/change timestamps, and a second digest
  after parsing; and
- refuses to emit a report if the file changed during inspection.

Two synthetic regression tests cover symlink and non-regular paths. On commit
`2226dbdbc7e7ab2385960454068930cfeb4a7859`:
- Foundation Model Lab CI [run #255](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48334154627): **PASS**, 126 Python tests; manifest validation passed.
- Agent Engine Tests [run #332](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48334154541): **PASS**, 14/14.

This validates the inspector code and synthetic tests only. No NVIDIA shard was
downloaded or audited, and no license, source-revision, privacy, or training
approval is claimed. Production manifest remains empty; real training has not
started.

### Parquet descriptor-path regression coverage (2026-12-09)

The first CI pass for the descriptor-bound Parquet hash change covered the
symlink/non-regular early rejection paths. To ensure the actual Parquet reader
uses the same open descriptor and detects in-place mutation, two additional
integration-style synthetic tests now:
- write a tiny Parquet fixture, run the full auditor, and compare the report
  digest/size with the inspected file; and
- append bytes during row summarization and assert the auditor refuses to emit
  a misleading report.

On commit `8952768d45547dc47261daef8a533e217670f7da`:
- Foundation Model Lab CI [run #257](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48334592932): **PASS**, 128 Python tests; manifest validation passed. Both descriptor/hash integration tests passed.
- Agent Engine Tests [run #334](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48334592886): **PASS**, 14/14.

The test fixtures are synthetic and do not represent or approve NVIDIA data.
No third-party shard was downloaded or audited. The production manifest remains
empty and real training has not started.

### ASR metadata confinement and corpus approval-hash hardening (2026-12-09)

A further source review found that the local Hindi ASR auditor accepted a caller-
supplied metadata path without constraining it to a single filename. It also
validated the clips directory only while processing a metadata row, so an empty
metadata file could bypass the clips-directory symlink check.

The ASR auditor now requires each metadata argument to be a single filename
inside its split and validates the clips directory even for empty metadata.
Regression tests cover parent/absolute/nested metadata paths and a symlinked
clips directory with an empty TSV.

The manifest's training and evaluation artifact verifiers now hash through one
open descriptor, reject symlink/non-regular corpus files, and compare file
identity/size/timestamps plus a second digest to detect mutation during hashing.
Tests cover training/evaluation symlink rejection, a successful approved
held-out evaluation artifact, and a synthetic mutation during hash verification.

CI history for these changes:
- The first run exposed one stale test expectation: it expected the former
  symlink-specific error text, while the hardened validator now reports the
  broader and correct "clips directory must be a real directory" condition.
  The assertion was updated to match the validation contract; no production
  code failure was involved.
- The corrected ASR + manifest verifier commit
  `ada2044e181852d1fc1897dff4eeae2fe39d6f76` passed Foundation Model Lab CI
  [run #263](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48338293583):
  133 tests, manifest validation passed; Agent Engine
  [run #340](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48338293554):
  14/14 passed.
- One additional regression test for mutation during corpus hashing was then
  added in commit `533c28993887546206095d72bfbc5bbd759e0efc`; its exact-head CI
  is pending.

No third-party corpus was downloaded or approved. The production manifest
remains empty and no real corpus training has occurred.

The corpus-hash mutation regression test initially failed because its test
module had not imported `unittest.mock.patch`; the production verifier was not
implicated. The missing test import was added in
`d39658cba20c9ad8ab3e8f22f92425c6bf93eced`. Exact-head CI then passed:
- Foundation Model Lab CI [run #266](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48338753086): **PASS**, 134 Python tests; manifest validation passed.
- Agent Engine Tests [run #343](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48338752991): **PASS**, 14/14.
- The new mutation-during-hashing regression test passed, as did the ASR metadata confinement and symlink tests.

The subsequent worklog-only commit will receive its own exact-head CI check.


### Common Voice archive-to-extracted-tree binding (2026-12-10)

The earlier limitation has now been addressed in code. The MDC auditor streams
the supplied TAR.GZ without extracting it, hashes regular archive members, finds
the unique shared root containing `train.tsv`, `dev.tsv`, and `test.tsv`,
and compares each audited split metadata file and each matched non-empty audio
clip against the corresponding archive member by size and SHA-256. It rejects
unsafe member paths, non-regular entries, duplicate archive paths, missing or
ambiguous split roots, mismatched file bytes, and archive mutation detected by
a post-stream re-hash. The report records the archive root, the number of
verified metadata/audio files, and any referenced audio files that were missing
from the extracted tree.

Regression coverage now uses a real synthetic TAR.GZ fixture, verifies all
three metadata files and three clip files are bound to the archive, and rejects
a modified extracted clip. Existing tests that intentionally edit extracted
metadata rebuild the synthetic archive to keep their fixtures internally
consistent. This proves the auditor's member-binding behavior on synthetic
fixtures only; it does not verify any real Mozilla archive or confer dataset
rights/consent approval.

Commits:
- `f9d582780b33f5eab0bd3c10c25b8dd0135153b1` — archive-member verification.
- `867e572a1f0a9f03fb7aba0d50088b7535dc9eae` — TAR.GZ and mismatch regression tests.

Exact-head CI on `83d7c47dd6279363f7b49cf162d89edeb87e52f8` passed:
- Foundation Model Lab CI [run #282](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48456619441): **PASS**, production manifest validation passed and **140 Python tests passed**, including the synthetic TAR.GZ archive-binding and tampered-extracted-clip regression tests.
- Agent Engine Tests [run #359](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48456619281): **PASS**, **14/14 tests passed**.

This validates archive-member binding against synthetic TAR.GZ fixtures only. No real Mozilla Common Voice archive has been downloaded or audited. The production manifest remains empty; no real corpus training has started.


### Malformed Common Voice archive handling (2026-12-10)

The archive-binding reader now converts malformed TAR.GZ errors into a clear
validation failure instead of leaking a low-level tarfile traceback. A new
regression test supplies invalid archive bytes and confirms the safe error.

Exact-head CI on `ee8b85520f31730dffb24af6429a18ea9b509c36`:
- Foundation Model Lab CI [run #283](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48456868738): **PASS**, **141 Python tests passed** and manifest validation passed.
- Agent Engine Tests [run #360](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48456868736): **PASS**, **14/14 tests passed**.

The synthetic archive tests do not represent a real Mozilla download. The
production manifest remains empty; no real corpus has been approved and no
real training has started.


## Verification update — 2026-12-10

Latest code commit `da7cf44386e19f33b0d2abaad2e2f5bc4ed48651` fixes a regression-test import omission in the Common Voice ASR metadata-mutation test. The preceding Foundation CI failure was a test harness `NameError` (`auditor` was referenced without importing the module); it was not a corpus/training runtime failure.

Exact-head CI for `da7cf443`:
- Foundation Model Lab CI run [#48457883791](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48457883791): success; manifest validation succeeded; **144 Python tests passed**; synthetic training smoke tests completed.
- Agent Engine Tests run [#48457883830](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48457883830): success; **14/14 tests passed**.

The run logs include non-fatal dependency/runtime warnings (PyTorch reports NumPy unavailable in the test environment; GitHub reports Node 20 action deprecation). These did not fail either workflow and are not evidence of a corpus issue.

A follow-up source review rechecked the Tatoeba importer, NVIDIA Indic shard auditor, production manifest validator, and their regression tests. These remain audit/preparation-only: no dataset artifact has been supplied or approved, and the production manifest remains empty. No real corpus training has started.

**PR #87 remains Draft and Unmerged.** No rebase, merge, main-branch edit, license acceptance, or gated data access was performed.

## Follow-up hardening — stable MDC metadata snapshots (2026-12-10)

A source review found a time-of-check/time-of-use gap in the official Mozilla Data Collective auditor: split metadata was parsed through a no-follow descriptor, but archive binding later reopened the path to compute its size and hash. A file changed between those operations could make the archive-binding evidence refer to bytes other than the metadata snapshot actually parsed.

The auditor now reads each split TSV as bytes from one no-follow regular-file descriptor, computes SHA-256 over those exact bytes, verifies descriptor identity/size/mtime/ctime before and after reading, and parses the captured UTF-8 snapshot. The exact (size, SHA-256) snapshot identity is passed internally to archive binding; the path is not reopened for metadata hashing. Internal identity data is removed before the public report is serialized. A regression test mutates the metadata file during the read and asserts that the auditor refuses the snapshot.

Exact-head verification for code commit `2a26e53a7c07e10047eb774309f4232a833417d6`:
- Foundation Model Lab CI run [#48458398340](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48458398340): success; **145 Python tests passed**.
- Agent Engine Tests run [#48458398280](https://github.com/egalego-sudo/Quantum-AI/actions/runs/48458398280): success.

The workflow also runs synthetic training smoke tests only. This is not real corpus training and does not approve any dataset. Production manifest remains empty. PR #87 remains Draft and Unmerged.

## 2026-12-10 follow-up — train/evaluation isolation and stable alignment inputs

This follow-up changes the implementation gates, not the dataset approval status.

### Code changes

- Training now requires a distinct approved training artifact (`usage=train`, `split=train`) and checkpoint-selection artifact (`usage=evaluate`, `split=validation`). The training corpus is no longer split internally for checkpoint selection.
- Training and validation are read through no-follow regular-file descriptors. Device/inode/size/timestamp identity is checked before and after reading, and the exact bytes are bound to the manifest SHA-256.
- Checkpoints record both dataset IDs, SHA-256 values, usage roles, split labels, license IDs and source URLs. Resume requires the same training and validation dataset identities/hashes.
- Final language-model and reasoning evaluation require a separately approved `usage=evaluate`, `split=test` artifact. The test corpus must differ by both ID and SHA-256 from the checkpoint's training and validation artifacts.
- Evaluation tools now read the final test file from a stable no-follow snapshot and reject checkpoints missing valid training/validation provenance or carrying inconsistent split roles.
- Reward-model, DPO and PPO prompt inputs now use the same stable no-follow snapshot reader before parsing. The default alignment-input limit is 64 MiB (`--max-dataset-mb` overrides it). Their output artifacts retain dataset usage/split provenance.
- Reward-model and DPO checkpoint selection now use separate, independently approved preference training and validation JSONL artifacts. Stable snapshots bind both files to their approved SHA-256 values; the validation file must have `usage=evaluate`, `split=validation`, a distinct hash, and no duplicate example IDs or exact prompt/chosen/rejected triples across the split.
- PPO currently reports training-rollout reward only; it does not claim an independent validation score or a safety/generalization guarantee.
- Final language-model and reasoning benchmarks also reject reuse of alignment preference, validation, and PPO prompt datasets when those provenance records are present in checkpoint metadata.

### Regression and CI evidence

- Added tests for separate train/validation corpora, rejection of missing or incorrect checkpoint provenance, final-test reuse, symlinked test inputs, stable snapshot hash mismatch and concurrent mutation.
- Updated BPE, alignment, reward-model, DPO and PPO synthetic fixtures to follow the governed input requirements.
- Foundation Model Lab CI on commit `dedf333fda35190445f77b592c38ad0116f6cd63`: **167 tests passed**, production manifest validation passed, workflow success. Run: https://github.com/egalego-sudo/Quantum-AI/actions/runs/48463191753
- This CI result covers the exact tested commit; any later code change requires a new verification run.

### Dataset status remains unchanged

- Approved training datasets: **0**
- Approved validation datasets: **0**
- Approved final-test datasets: **0**
- Production `manifest.json`: empty
- Actual corpus archive bytes audited in this follow-up: none
- Real model training: not started

No legal, consent, privacy, or source-rights approval is implied by synthetic fixtures or passing tests. The PR remains Draft and Unmerged.

## 2026-12-10 follow-up — independent preference validation

Reward-model and DPO trainers no longer create an internal random 90/10 validation slice from the training preference file. Each now requires a separately approved validation JSONL record with `usage=evaluate`, `split=validation`. Both files are read from stable no-follow snapshots, each is hash-bound to its manifest record, and validation examples must be disjoint by ID and exact `(prompt, chosen, rejected)` tuple. A duplicate full-file SHA-256 is rejected by manifest validation. The saved reward/DPO artifacts retain both training and validation provenance.

The final language-model and reasoning benchmark gates also compare the final test artifact against alignment provenance (preference training, preference validation, and PPO prompt data), not just the original pretraining corpora.

Latest implementation verification on commit `5f1eca1938377ddf7f559321f5675cafc7198561`: **171 tests passed**; production manifest validation passed. Run: https://github.com/egalego-sudo/Quantum-AI/actions/runs/48464226399

The production manifest remains empty. No real corpus was approved, downloaded, or trained in this step.


## 2026-12-10 follow-up — chained alignment provenance and PPO reward binding

A further code audit found two connected gaps in the alignment pipeline:

1. DPO replaced the checkpoint's previous `alignment` metadata instead of preserving it. PPO then replaced DPO's alignment metadata again, so a final benchmark could see only the last stage and miss datasets used by earlier stages.
2. PPO checked reward-model architecture and tokenizer compatibility but did not verify that the reward model had been trained from the exact policy checkpoint it was scoring. Matching architecture alone is insufficient: identical model dimensions do not imply identical learned weights.

**Code changes on this branch:**
- Added `alignment_provenance.py`, which recursively validates all dataset artifacts in nested alignment lineage, rejects malformed ID/hash pairs, and rejects final test reuse at any recorded stage.
- DPO checkpoints now preserve prior alignment metadata under `parent_alignment`.
- PPO checkpoints now preserve their input policy's alignment lineage and explicitly record the reward model's training and validation preference datasets.
- PPO now loads the reward checkpoint from one captured byte snapshot, checks its recorded base-checkpoint SHA-256 against the policy checkpoint, and records that same reward-checkpoint digest. A reward model trained against a different policy checkpoint is rejected.
- Both token-level and reasoning final evaluators use the shared recursive provenance validator.
- Added regression tests for nested DPO→PPO lineage, reward-model provenance, malformed nested artifacts, final-test contamination through earlier alignment stages, and reward/policy checkpoint mismatch.
- The integration fixture now trains the PPO reward model against the exact DPO policy checkpoint, matching the required real workflow.

**Important operational correction:** train DPO first; if PPO will optimize that DPO checkpoint, train the reward model using that exact DPO checkpoint as its `--checkpoint` input. A reward model trained against the earlier SFT/base checkpoint is not interchangeable.

These are code-level safeguards only. They do not create human preference data, establish dataset rights, or constitute real alignment training. The production manifest remains empty and real training remains blocked pending authorized source review.


## 2026-12-10 source triage — candidate ranking, no artifact approval

A new source-level review was added to `CANDIDATE-CORPUS-REVIEW.md`. Official dataset pages and project documentation were compared for Hindi, English, parallel text, and code sources. No corpus was downloaded, no terms were accepted, no artifact hash was fabricated, and no manifest record was added.

- **Sangraha:** best next candidate for a small Hindi/English inspection, limited to pinned `verified/hin` and `verified/eng` paths. The dataset card declares CC-BY-4.0 and distinguishes verified, unverified, and synthetic subsets. Verified includes scraped websites, OCR PDFs, and transcribed media; underlying rights, privacy, consent, and attribution still need source-level review. Unverified and synthetic are excluded from the initial candidate.
- **HPLT v2 Hindi:** deferred because its listed Hindi artifacts are very large and HPLT explicitly licenses the packaging CC0 while stating it does not own the underlying text. CC0 packaging is not a blanket source-work clearance.
- **IndicTrans2 BPCC:** potential parallel-text research source only. BPCC-Mined/existing seed components, BPCC-H-Wiki/Daily, IN22 benchmark sets, and model/code have distinct license statements. IN22 remains benchmark-only; each BPCC component needs separate source review.
- **IIT Bombay English-Hindi / OPUS:** excluded for commercial training because the OPUS listing identifies CC-BY-NC 4.0 and component corpora retain their own licenses.
- **The Stack v2:** deferred; terms-gated access and per-source repository licenses require a user/maintainer-led access and compliance process.
- **CodeSearchNet:** potential code candidate only after reconstructing the original license/provenance per repository/file. The tooling repository's MIT license is not a blanket license for extracted code.

The next safe acquisition sequence is: pin the exact Sangraha revision and Hindi/English verified file list; inspect metadata/schema and source-level attribution/rights evidence; only then consider a small authorized sample for human privacy, quality, and contamination review. Code data should begin from a small allowlist of individually reviewed permissively licensed repositories, not a bulk mirror.

The production manifest remains empty. These are candidate rankings, not approvals, not artifact-byte audits, and not a legal determination.
