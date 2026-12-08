# QUANTUM AI capability benchmark contract

This benchmark harness measures observable application behavior through injected
model and evaluator adapters. It does not claim GPT-6 equivalence, model-weight
parity, or a score unless every case in the submitted suite was actually invoked
and evaluated.

## Twenty capability dimensions

The suite defines one reproducible scenario for each of: complex reasoning,
mathematics, coding, repository comprehension, bug fixing, scientific research,
multilingual understanding, image understanding, audio processing, long-context
retrieval, tool selection, multi-step completion, agent recovery, memory accuracy,
security resistance, instruction following, answer factuality, test generation,
code quality and end-to-end completion.

## Adapter contract

Call \`runCapabilityBenchmark\` with:

- \`cases\`: one or more cases containing unique \`id\`, a registered \`capability\`,
  a prompt and a review rubric.
- \`invoke\`: an adapter that actually calls the configured model/provider and
  returns response text, optionally with provider/model/token metadata.
  It must honor the supplied `AbortSignal` (for example, pass it to the provider SDK's
  request/fetch call). On timeout the runner aborts the signal, but JavaScript
  cannot forcibly stop an adapter that ignores cancellation; such an adapter
  may continue consuming resources or incurring provider charges.
- \`evaluator\`: an evaluator with a stable \`id\` and an async \`evaluate\` method.
  It returns \`passed\`, optional normalized \`score\` from 0 to 1, evidence and
  limitations.
- \`provider\` and \`model\`: the exact identifiers used for this run.

The runner records a SHA-256 digest rather than storing raw model output. Evaluator
evidence, limitations and reasons are secret-redacted; fields that echo the full
model response or a substantial response excerpt are omitted. This is a
defence-in-depth filter, not a substitute for reviewing evaluator output schemas.
It records invocation/evaluator errors as failed cases.

Per-dimension scores are null unless all cases for that dimension were evaluated
with numeric scores. A scoreless evaluation can still count toward the pass
rate, but its dimension remains `incomplete` and has no score. The overall
score is available only when the complete twenty-dimension catalog is covered,
every submitted case is evaluated, and every case has a numeric score. Smaller
custom suites therefore never receive an `overallScore`; they can report only
dimension-level results.

## Important evaluation limits

A rubric is not proof of correctness. A model-graded evaluator is not an
independent verifier; report its identity and treat its score accordingly.
Prefer deterministic reference tests, execution evidence, blinded human review
or independently sourced answer keys. Do not use generated synthetic cases as
a substitute for a validated public benchmark. Do not compare scores across
different suite versions, model settings, provider versions or evaluator
versions without documenting the differences.

The twenty built-in cases are scenario definitions, not evidence that any model
has passed them. This PR's contract tests validate the harness itself; they do
not invoke Groq or measure QUANTUM AI's reasoning quality.
