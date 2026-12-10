# QUANTUM AI — Foundation Model Lab

**Creator by Bittu Pandit**

This directory is an original, small-scale research implementation of a decoder-only Transformer language model. It is a foundation for learning, experimentation and reproducible engineering—not a copy of GPT-6 and not a claim of GPT-6-level capability.

## Scope and limitations

- Implements byte-level UTF-8 tokenization, causal self-attention, pre-normalized Transformer blocks, next-token training and autoregressive sampling.
- Includes `load_checkpoint()` with PyTorch's restricted `weights_only=True` loader and validation of format, tokenizer, config, tensor keys/shapes, finite values and tied embeddings.
- Starts with randomly initialized weights. It does not include pretrained weights, proprietary model code, hidden prompts, private datasets or OpenAI model parameters.
- The default model is intentionally tiny for correctness tests and educational experiments. It is not a competitive assistant and cannot be expected to answer general questions until trained on a large, lawful, high-quality corpus.
- Training quality depends on data quality, tokenizer design, compute, optimization, evaluation and safety work. A successful unit test proves software behavior only—not intelligence.
- Never place API keys, personal data, copyrighted bulk corpora without rights, or production user conversations in training data.

## Requirements

Python 3.10+ and PyTorch 2.2+.

```bash
python -m pip install torch
python -m unittest discover -s foundation-model -p 'test_*.py' -v
```

## Train a small experiment

Prepare two UTF-8 plain-text artifacts that you have the right to use: a training-only file and a separately approved validation file:

```bash
python foundation-model/train.py --text-file ./prepared/train.txt --dataset-id YOUR_APPROVED_TRAIN_DATASET_ID --validation-file ./prepared/validation.txt --validation-dataset-id YOUR_APPROVED_VALIDATION_DATASET_ID --steps 500 --batch-size 16 --block-size 128 --output ./quantum-small.pt
```

The script first checks `foundation-model/datasets/manifest.json` (or `--manifest`) and refuses to run unless `--dataset-id` identifies an approved `usage=train`, `split=train` artifact and `--validation-dataset-id` identifies a separately approved `usage=evaluate`, `split=validation` artifact. The `test` split is deliberately rejected by the training loop and reserved for final, one-time evaluation. Both exact SHA-256 values are verified, and both files are read through no-follow stable snapshots before tokenization. The training file is never split internally and never supplies its own validation examples; held-out evaluation comes only from the separately approved evaluation file. Validation loss uses fixed, evenly spaced windows that do not consume the training RNG, then gradients are clipped, a linear-warmup/cosine-decay learning-rate schedule is applied, and model plus optimizer/RNG state are saved from the step with the lowest observed held-out loss. The checkpoint records the step, token throughput and available peak CUDA memory. Continue a run with `--resume ./quantum-small.pt`; the resume path requires the same approved dataset hash and model configuration, and the `--steps` value is the new total target step count. Each checkpoint records both the training and held-out evaluation dataset IDs, SHA-256 values, license IDs and source URLs, plus key training hyperparameters. Resume rejects a checkpoint if either approved corpus identity/hash changes. Load a saved research checkpoint with `from core import load_checkpoint; model, metadata = load_checkpoint('./quantum-small.pt')`; the loader rejects unsupported formats and malformed weights. The validation split is not a substitute for a held-out benchmark. Use small values first; training memory grows with batch size, context length, width and layer count.

## Next research gates

1. Curate and document licensed multilingual datasets with provenance and deduplication; training now requires an approved manifest record and matching artifact SHA-256.
2. Evaluate tokenizer alternatives for Hindi/English and code.
3. Add deterministic benchmark suites and contamination checks.
4. Profile memory/latency and choose realistic training hardware.
5. Add safety tuning, instruction tuning and human evaluation only after base-model validation.
6. Compare against public baselines using identical held-out tasks and disclose compute/data.

**Honesty rule:** call this an experimental Transformer implementation until a trained checkpoint and independent evaluations justify stronger claims.

## Held-out benchmark evaluation

The evaluation CLI measures byte-level next-token cross-entropy, perplexity,
next-token accuracy, evaluation throughput, and autoregressive generation
throughput. It requires a separate, human-approved manifest record with
`usage=evaluate` and `split=test`; the test artifact must differ from the
checkpoint's pretraining and checkpoint-selection corpora, plus any reward,
preference, DPO, or PPO dataset provenance recorded in its alignment metadata. The exact artifact SHA-256 is checked before evaluation. Keep this
final test corpus untouched until model selection is complete.

```bash
python foundation-model/evaluate.py \
  --checkpoint ./quantum-small.pt \
  --text-file ./held-out-test.txt \
  --dataset-id YOUR_APPROVED_EVALUATION_DATASET_ID \
  --manifest foundation-model/datasets/manifest.json \
  --output ./quantum-evaluation.json \
  --cpu
```

Results include model configuration, parameter count, dataset provenance,
hardware/device, seed, and checkpoint training metadata. Compare models only
on the same frozen test artifact and settings; do not tune on the test split.
Perplexity and token accuracy measure byte-level language modeling, not
reasoning, factuality, instruction following, safety, or general intelligence.
The generated text is not quality-scored by this harness. A separate curated
task suite and human review are required for those claims.

## Curated reasoning task benchmark

For a task-level check, prepare a UTF-8 JSONL file with one object per line.
Each object must contain exactly `id`, `category`, `prompt`, and
`reference`. Use human-reviewed, unambiguous questions and expected answers.
Register the exact JSONL artifact in the dataset manifest with
`usage=evaluate`, `review_status=approved`, and `split=test`. The
benchmark rejects the checkpoint's training and checkpoint-selection
validation artifacts; keep this final test set untouched until model
selection is complete.

```bash
python foundation-model/evaluate_reasoning.py \
  --checkpoint ./quantum-small.pt \
  --task-file ./reasoning-heldout.jsonl \
  --dataset-id YOUR_APPROVED_REASONING_DATASET_ID \
  --manifest foundation-model/datasets/manifest.json \
  --output ./reasoning-report.json \
  --max-new-tokens 24 \
  --cpu
```

The report includes exact-match accuracy overall and by category, raw model
outputs, task references, dataset provenance, checkpoint metadata, and seed.
Normalization only case-folds Unicode, trims ends, and collapses whitespace;
it does not forgive semantically equivalent wording or alternate numeric
formats. This deliberately strict score needs human review for ambiguous
answers. Do not tune on the test split. The current randomly initialized
research model is expected to perform poorly until it is trained; this harness
measures performance and does not itself improve model capability.


## Deterministic corpus preparation (approval remains manual)

For a small, auditable first pass, prepare a UTF-8 text file with one
document/example per line. The utility normalizes Unicode to NFC, removes
blank lines and exact duplicate documents, then makes a deterministic,
seeded train/validation split. It writes SHA-256 hashes and a manifest
template for both output artifacts.

```bash
python foundation-model/datasets/prepare_corpus.py \
  --input ./lawful-source.txt \
  --train-output ./prepared/train.txt \
  --validation-output ./prepared/validation.txt \
  --manifest-output ./prepared/manifest-draft.json \
  --dataset-prefix my-reviewed-corpus \
  --source-url https://example.org/source-description \
  --license-id CC-BY-4.0 \
  --license-url https://creativecommons.org/licenses/by/4.0/ \
  --languages hi,en \
  --validation-fraction 0.1 \
  --seed 2026
```

**Important:** generated manifest records deliberately use
`usage=not_permitted` and `review_status=pending`. This tool does not
grant copyright permission or approve data. A human must verify source
rights, license compatibility, attribution, privacy/consent, personal or
sensitive data, quality, contamination, and split suitability. Only then
may an authorized maintainer edit the manifest to reflect the actual
permissions and approval decision. The current utility performs exact
deduplication only; it does not detect paraphrases, benchmark leakage,
personal information, or harmful content. Keep the original source and
document your review.

## Experimental byte-pair tokenizer

Alongside the backwards-compatible UTF-8 byte tokenizer used by existing
checkpoints, `bpe_tokenizer.py` provides a deterministic byte-pair tokenizer.
It begins with all 256 byte values, learns frequent adjacent merges from
reviewed local text, and therefore round-trips Hindi, English and emoji
without an unknown-token fallback. Its JSON vocabulary is versioned and
validated on load.

```bash
python -m unittest discover -s foundation-model -p 'test_*.py' -v
```

The training CLI supports `--tokenizer bpe`. It learns merges from the
training-side text only, sets the Transformer vocabulary to the exact BPE
vocabulary, and embeds the versioned merge table in the checkpoint.
`load_checkpoint`, held-out evaluation, and reasoning evaluation reconstruct
the tokenizer from that checkpoint. Existing `utf8-byte-v1` checkpoints
remain backward compatible. BPE models and their tokenizer must be trained
together; never substitute a different tokenizer after training.

## Instruction-tuning data preparation

`prepare_instructions.py` validates a JSONL file of reviewed
`prompt`/`response` pairs and creates a deterministic text corpus in a
simple instruction/response format. It emits a manifest draft with
`usage=not_permitted` and `review_status=pending`; it does not grant data
rights or approve training. After a human verifies provenance, consent,
privacy, license and quality, the approved corpus can be passed to the
existing next-token training CLI as a small supervised fine-tuning run.

```bash
python foundation-model/prepare_instructions.py \
  --input ./reviewed-instructions.jsonl \
  --output ./prepared/instructions.txt \
  --manifest-output ./prepared/instructions-manifest.json \
  --dataset-id reviewed-instructions-v1 \
  --source-url https://example.org/dataset-card \
  --license-id CC-BY-4.0
```

This preparation utility does not itself perform RLHF. Separate
`reward_model.py`, `train_dpo.py`, and `train_ppo.py` scripts provide
research-scale pairwise reward training, offline DPO, and episodic PPO
rollout/optimization. Their existence does not imply that any real human
preference corpus has been collected or any production safety alignment run
has been completed.

## CPU dynamic INT8 inference export

`quantize.py` safely loads a validated research checkpoint, dynamically
quantizes eligible linear layers to INT8 on CPU, traces a logits-only
TorchScript inference module, and writes a JSON provenance sidecar with the
source checkpoint SHA-256 and model configuration. Quantization is an
inference artifact; it does not modify the original checkpoint or guarantee
a speedup on every CPU. Benchmark latency and quality on the target hardware
before deployment.

```bash
python foundation-model/quantize.py \
  --checkpoint ./quantum-small.pt \
  --output ./quantum-small-int8.ts
```

## Preference alignment objectives (DPO/PPO)

`alignment.py` implements numerically checked DPO loss and PPO clipped
policy/value objectives, with unit tests for gradients, finite outputs and
invalid inputs. These are reusable objective primitives—not an end-to-end
RLHF pipeline. The repository does not yet contain an independently trained
reward model, trusted human preference labels, rollout collection, PPO
optimizer orchestration, or safety evaluation. Do not describe the model as
RLHF-trained until those stages have been run and independently evaluated.


## Supervised fine-tuning from a validated checkpoint

The training CLI supports a separate supervised fine-tuning run using
`--init-checkpoint`. It loads the original checkpoint with the restricted
weights-only loader, reuses its exact tokenizer and architecture, verifies
the new instruction corpus against an approved training manifest entry, and
records the parent checkpoint SHA-256. The prepared instruction text should
contain reviewed prompt/response examples and the corpus must be approved
before use.

```bash
python foundation-model/prepare_instructions.py --input ./reviewed-instructions.jsonl \
  --output ./prepared/instructions.txt --manifest-output ./prepared/instructions-manifest.json \
  --dataset-id reviewed-sft-v1 --source-url https://example.org/dataset-card --license-id CC0-1.0

# After reviewing provenance and explicitly approving the manifest record:
python foundation-model/train.py --text-file ./prepared/instructions.txt --dataset-id reviewed-sft-v1 --validation-file ./prepared/validation.txt --validation-dataset-id reviewed-validation-v1 --manifest ./prepared/combined-approved-manifest.json --init-checkpoint ./quantum-bpe.pt --steps 3000 --output ./quantum-sft.pt
```

## Reward model, DPO and PPO research pipelines

`reward_model.py` trains a Bradley-Terry pairwise reward model from approved
JSONL records containing exactly `id`, `prompt`, `chosen`, and
`rejected`. It saves a reward checkpoint tied to the source model and
training and independent validation preference-corpus SHA-256 values. Repeated IDs or exact prompt/chosen/rejected triples across the two files are rejected.

```bash
python foundation-model/reward_model.py --checkpoint ./quantum-sft.pt \
  --preference-file ./reviewed-preferences-train.jsonl --dataset-id reviewed-prefs-train-v1 \
  --validation-file ./reviewed-preferences-validation.jsonl --validation-dataset-id reviewed-prefs-validation-v1 \
  --manifest ./combined-reviewed-manifest.json --steps 2000 --output ./reward.pt
```

`train_dpo.py` runs offline DPO against a frozen reference copy of the
starting policy. `train_ppo.py` samples response rollouts, scores them with
the trained reward model, and performs clipped policy/value optimization
with a learned prompt-value head. Reward-model and DPO training require
separate approved training and validation preference JSONL artifacts; they
never select checkpoints using rows drawn from the training file. Repeated example IDs and exact prompt/chosen/rejected duplicates across the two files are rejected. Both files
are read from no-follow stable snapshots and their hashes are checked against
the manifest. The default per-file input-size limit is 64 MiB and can be
changed with `--max-dataset-mb`. PPO currently reports training-rollout reward
only; it does not claim an independent validation score. Keep final test data
separate from both training and checkpoint-selection validation.

```bash
python foundation-model/train_dpo.py --checkpoint ./quantum-sft.pt \
  --preference-file ./reviewed-preferences-train.jsonl --dataset-id reviewed-prefs-train-v1 \
  --validation-file ./reviewed-preferences-validation.jsonl --validation-dataset-id reviewed-prefs-validation-v1 \
  --manifest ./combined-reviewed-manifest.json --steps 1000 --output ./quantum-dpo.pt
```

Before PPO, train the reward model from the exact policy checkpoint that PPO will optimize. For example, if PPO starts from `quantum-dpo.pt`, run the reward-model command again with `--checkpoint ./quantum-dpo.pt`; PPO rejects a reward checkpoint whose recorded base-checkpoint SHA-256 does not match its policy input. PPO checkpoints also preserve the prior alignment lineage and the reward model's training/validation dataset provenance, so final benchmarks can check every recorded stage rather than only the latest one.

The PPO implementation is an episodic research baseline with a scalar
response reward and prompt-value baseline; it is not a production-grade
token-level long-horizon RLHF system. Preference labels, prompt safety,
reward-model calibration, reward hacking, distribution shift, and human
review remain essential. Never treat the reward score as a safety guarantee.

## Held-out FP32 versus INT8 comparison

`benchmark_quantized.py` compares a validated FP32 checkpoint and its
TorchScript INT8 export on the same approved held-out corpus. It reports
cross-entropy, perplexity, token accuracy, top-1 agreement, KL divergence,
median/p95 CPU latency and median latency speedup. It must be run on the
actual target CPU to make hardware claims; CI measurements are not Android
phone measurements.

```bash
python foundation-model/benchmark_quantized.py --checkpoint ./quantum-ppo.pt \
  --quantized ./quantum-ppo-int8.ts --text-file ./heldout-test.txt \
  --dataset-id YOUR_APPROVED_TEST_ID --manifest ./heldout-manifest.json \
  --output ./quantization-comparison.json
```

## Current evidence boundary

The CI fixtures are synthetic and intentionally tiny. They verify that the
pretraining, BPE checkpoint, supervised fine-tuning, reward-model, DPO, PPO,
INT8 export and comparison code paths execute end-to-end; they are not a
real-world training run or benchmark score. The repository's production
dataset manifest remains empty until a maintainer adds lawful, reviewed
corpora. No large-corpus trained model, human-reviewed preference model,
independent benchmark score, or target-Android latency result is claimed.


## Bounded Parquet corpus ingestion

AI4Bharat and other research corpora may be distributed as Parquet. The
optional Parquet adapter reads only the selected text column in bounded
Arrow batches, enforces input/row/document limits, normalizes Unicode to NFC,
removes exact duplicate documents, and assigns deterministic train/validation
splits by a seeded document hash. Split assignment does not require loading
the full text corpus or every document hash in Python RAM; exact-deduplication
hashes are indexed in a temporary SQLite database with a bounded page cache.

Install the optional reader and prepare a local corpus:

\`\`\`bash
python -m pip install pyarrow
python foundation-model/datasets/prepare_parquet.py \\
  --input ./source.parquet --text-column text \\
  --train-output ./prepared/train.txt \\
  --validation-output ./prepared/validation.txt \\
  --manifest-output ./prepared/manifest-draft.json \\
  --dataset-prefix reviewed-corpus \\
  --source-url https://example.org/dataset-card \\
  --source-revision YOUR_PINNED_COMMIT_SHA \\
  --source-file train-00000.parquet \\
  --license-id CC-BY-4.0 \\
  --license-url https://creativecommons.org/licenses/by/4.0/ \\
  --languages hi,en --batch-size 1024 --max-input-mb 4096
\`\`\`

Pass the immutable upstream revision with `--source-revision` and repeat
`--source-file` for each exact upstream file. These values and the original
Parquet file SHA-256 are copied into each draft manifest record. The adapter
never downloads data, infers license rights, or approves a dataset. Its manifest records remain \`usage=not_permitted\` and
\`review_status=pending\`. A maintainer must separately verify the exact
source revision/files, terms and intended-use compatibility, attribution,
privacy/consent, sensitive data, quality, contamination, and train/test
separation before changing any approval fields. A hash proves artifact
identity, not permission. The Parquet input itself must be retained and
audited by the maintainer; its source hash is included in the preparation
report.


## Strict dataset approval evidence

A manifest record marked `approved` for training or evaluation must now include
`source_revision`, `source_files`, `reviewed_by`, `reviewed_at`, and
`review_evidence`, plus `privacy_review: true`. This ties approval to a
specific immutable source revision and file list and makes the human review
record explicit. Approved training records additionally require
`commercial_use_approved: true`, because this app may be distributed or
monetized. A public license badge or a matching SHA-256 alone is not sufficient.
Evaluation records must use a held-out `validation` or `test` split; training
records must use `split=train`. Drafts remain pending and are not trainable.
The repository's production manifest remains intentionally empty until a
maintainer has actual artifact bytes and the required review evidence.
