# QUANTUM AI — Draft bilingual reasoning benchmark v2

**Creator by Bittu Pandit**

**Status: DRAFT — NOT APPROVED FOR TRAINING OR OFFICIAL EVALUATION**

## Purpose and scope

This is an original, small, exact-answer screening set intended to exercise basic
reasoning and knowledge in Hindi and English. Version 2 contains 37 paired
items (74 prompts): each pair tests the same task, numbers, assumptions and
expected answer in both languages. The set covers logic, mathematics,
arithmetic, physics, chemistry, biology, astronomy, computer science,
programming and short reading comprehension.

Category distribution (pairs): logic 5, mathematics 12, arithmetic 4,
physics 3, chemistry 2, biology 2, astronomy 2, computer science 3,
programming 2, and comprehension 2. The pairs are deliberately compact and
mostly low-to-moderate difficulty.
They are not a broad intelligence test and do not establish factuality,
robustness, safety, expert-level reasoning, or general model quality. Some
items use familiar school-level concepts and may be too easy to distinguish
strong models. Scores must be reported by language and category, not only as
one aggregate.

## Structural validation

Run from the repository root:

```bash
python3 foundation-model/datasets/validate_reasoning_benchmark.py
python3 foundation-model/datasets/test_validate_reasoning_benchmark.py
```

The validator checks UTF-8 JSONL parsing, exact schema, non-empty fields,
unique IDs/prompts, ID/category consistency, Hindi Devanagari and English
Latin-script presence, complete Hindi-English pairs, equal category counts,
known translated-reference equivalence, and the expected pair count. The
small explicit translation map catches only listed answer mismatches; it does
not prove that translations are semantically equivalent or that answers are
factually correct.

## Required human review before approval

Two independent reviewers fluent in Hindi and English should review every
pair and record:

1. Translation equivalence: same facts, quantities, units, scope and
   difficulty; natural Hindi rather than word-for-word awkward translation.
2. Answer correctness: independently solve each prompt and verify the
   reference answer, including units and stated conventions.
3. Ambiguity: confirm there is one defensible expected answer and no hidden
   assumptions; revise or remove ambiguous tasks.
4. Language quality: spelling, grammar, script, terminology and consistent
   technical vocabulary.
5. Difficulty and coverage: check category balance, cognitive diversity,
   and whether a model can guess answers from formatting alone.
6. Contamination: check overlap with training sources and held-out test sets.
7. Scoring: define exact-match normalization per answer type before running
   models; do not silently accept semantically different answers.

Record reviewer names/roles, date, per-item disposition, evidence, version
and SHA-256 in a review report. Do not self-approve based only on the
structural validator.

## Evaluation protocol

- Keep the Hindi and English halves paired and report both language scores.
- Report per-category accuracy, overall accuracy, invalid/abstained outputs,
  and confidence intervals where sample size permits.
- Run at least two independent prompt templates or disclose the exact
  prompt format; keep decoding parameters fixed across compared models.
- Freeze this set before evaluation. Do not tune a model against the held-out
  items and then report the same items as an unbiased test.
- Use a separate development set for prompt/model iteration and preserve a
  held-out test set for final reporting.
- Publish model/version, date, parameters, scoring script, raw anonymized
  outputs and limitations with results.

## Data governance

This draft is original project-authored content, not a downloaded corpus.
That does not automatically make it a validated benchmark. It remains
outside `foundation-model/datasets/manifest.json` and must not be used as
training data. It may only be promoted to an evaluation record after
independent human review, benchmark freeze, contamination checks and an
explicit approval record. No third-party corpus rights are granted by this
file.
