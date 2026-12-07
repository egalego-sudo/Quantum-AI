# QUANTUM AI — Draft Bilingual Reasoning Benchmark v1

**Creator by Bittu Pandit**

## Status: DRAFT — NOT APPROVED

This is an original, assistant-authored draft task set prepared for human review. It is not copied from an external benchmark. It is not in the dataset manifest and cannot be used by the governed evaluation CLI until the prompts, references, answer conventions, language quality and rights are reviewed and explicitly approved.

## Contents

- 24 short exact-answer tasks.
- English and Hindi prompts.
- Categories: logic, mathematics, physics, chemistry, biology, astronomy, computer science, programming, comprehension and arithmetic.
- Intended for smoke-testing answer formatting and basic reasoning only.

## Important limitations

1. Exact-match scoring is strict. Equivalent answers with different wording or notation may be scored wrong.
2. This is a small, low-difficulty draft and is not representative of broad intelligence, expert knowledge, factuality, safety or robustness.
3. Some tasks are intentionally deterministic arithmetic or textbook facts; this does not measure research ability or long-form reasoning.
4. Human reviewers must independently verify every reference answer and check Hindi naturalness, ambiguity, cultural assumptions and category balance.
5. Do not add a manifest entry with `review_status=approved` until that review and the permitted-use decision are complete.

## File

`reasoning-benchmark-v1.jsonl` uses the exact schema required by `evaluate_reasoning.py`: `id`, `category`, `prompt`, `reference`.

## Approval path

After review, record the dataset SHA-256, source/provenance, license decision, language coverage, intended use and split in the manifest. Keep this draft separate from training data; it is intended for a held-out evaluation split only.


## Version 2 — balanced bilingual review draft

The file `reasoning-benchmark-v2.jsonl` contains 48 original draft tasks:
24 Hindi tasks (IDs beginning `hi-`) and 24 English tasks (IDs beginning
`en-`). It covers logic, mathematics, physics, chemistry, biology,
astronomy, computer science, programming, comprehension and arithmetic.

Run the structural check from the repository root:

```bash
python foundation-model/datasets/validate_reasoning_benchmark.py
python -m unittest foundation-model/datasets/test_validate_reasoning_benchmark.py -v
```

A successful structural check confirms only JSONL schema, unique IDs/prompts,
length limits and the 24/24 language split. It does **not** certify factual
correctness, translation quality, ambiguity, cultural neutrality, rights,
or benchmark validity. Each task and reference answer still requires
independent human review. The v2 draft remains outside the production
manifest and must not be used for training or official evaluation until
that review and a separate held-out evaluation approval are recorded.
