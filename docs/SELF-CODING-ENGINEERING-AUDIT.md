# QUANTUM AI — Repository Coding Intelligence audit

**Creator by Bittu Pandit**

## Prioritized implementation plan and audit

This audit is based on the `main` baseline used by `feature/repository-coding-intelligence` (commit `da473e4257f7bed28799e8cb98d127cf58b4b73f`) and source reads of the Android app, backend, `backend/agents/`, Foundation Model Lab, knowledge base, build files, CI, and existing architecture/acceptance documents.

| Priority | Finding / work | Status |
|---|---|---|
| P0 | Reuse the generic DAG-based `backend/agents/agent-engine.js` instead of duplicating orchestration; add evidence-bearing repository source indexing and specialist review roles. | Implemented in this change; unit test locally available |
| P0 | Keep model plans as data: the existing `agent-plan-generator.js` and `agent-plan-schema.js` reject executable fields, and `agent-preview.js` does not run device actions. Preserve this safety boundary. | Existing design; no change |
| P0 | Avoid running generated code in the production Node backend. The existing repo has no isolated execution runtime; a child process on the same host is not, by itself, a sandbox. | Still blocked / not implemented; do not expose arbitrary command or patch endpoints |
| P1 | Add deterministic multi-file symbol/dependency indexing, lexical ranking, and static review markers, all bounded and free of model calls. | Implemented; see `repository-engine.js` |
| P1 | Surface grounded test file suggestions and clearly label test execution status as `not-run`; independent verification stays outside model evaluation. | Implemented in orchestrator output |
| P1 | Persist review history, build a cross-language parser/LSP integration, validated patch application/rollback, isolated builds, GitHub branch/PR automation, and Android dashboard. | Not implemented; require storage/permission/platform work and separate review |
| P2 | Actual approved model datasets/training and physical Android acceptance. | Blocked: `foundation-model/datasets/manifest.json` is empty; device and provider resources are not available in this repository session |

## Architecture/dependency map (observed)

- Android: `app/src/main/java/com/bittupandit/astraquantumai/MainActivity.kt` owns Compose navigation, storage wiring, calls to backend and local tools; `ContextIntelligence.kt` builds opt-in bounded chat context; `OfflineAiEngine.kt` provides optional third-party LiteRT/Qwen inference. `app/build.gradle.kts` targets Java 17 and Compose. `ApkPatchLibrary/` is separate JNI/CMake BSDIFF support.
- Backend: `backend/server.js` is the Node 20+ HTTP entry point, protecting provider secrets and routing chat, research, account/memory, quantum and existing agent preview routes. `backend/agents/agent-engine.js` provides task DAG execution, bounded retries/timeouts, memory, communications and allowlisted tools; the planner is a data-only model plan.
- Coding intelligence added here is a read-only library under `backend/coding-intelligence/`, reusing the agent controller; it currently is not wired to public HTTP or Android UI.
- Knowledge: `knowledge-base/` contains the JSONL/schema/source registry; backend `knowledge.js` uses bounded lexical lookup, not vectors.
- Research model: `foundation-model/core.py` defines a small educational decoder-only Transformer with byte/BPE checkpoint support; `train.py`, reward/DPO/PPO, evaluation and corpus governance are separate from product chat. No real approved dataset/checkpoint is present.
- CI: `.github/workflows/capability-ci.yml` includes backend tests, security audit, native smoke tests, Android tests/lint/APK and emulator tests on PR; `foundation-model-ci.yml` runs governed model tests when relevant paths change. The agent workflow only targets its named historic branch on push, plus PRs to main.

## Implementation boundaries

`repository-engine.js` scans only listed source/config formats, skips symlinks and common generated/dependency directories, caps file count and byte volume, extracts syntax-shaped symbol/import signals, resolves only relative local imports, and performs lexical term ranking. It is not a compiler, complete AST, embeddings index, or proof of correctness. Static security markers are review prompts, not confirmed vulnerabilities; matched source values are deliberately omitted.

The orchestrator uses the existing `AgentController` and reports its own deterministic agent task states. It does not invoke an LLM, apply a patch, execute tests, claim CI success, create a GitHub PR, or perform a deployment. Generated/untrusted code still must not be executed on the production backend.

**Current evidence status:** source audit — performed; new library and tests — implemented; test run in this environment — not available (no shell/test runner tool); CI — pending PR trigger; Android UI/sandbox/GitHub PR — not implemented. Existing creator credit and QUANTUM AI product branding remain unchanged.
