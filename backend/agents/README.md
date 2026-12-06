# QUANTUM AI Agent Engine — Foundation

This directory contains the first isolated implementation of the QUANTUM AI agent-orchestration foundation.

## Modules present

- `AgentController`: registers named agent handlers and coordinates task execution.
- `TaskPlanningEngine`: validates task graphs, dependencies, duplicate IDs and cycles.
- `ToolCallingEngine`: explicit allow-list for injected tools; sensitive tools can require explicit approval.
- `AutonomousExecutionLoop`: bounded task execution, dependency handling, retry limits, cancellation and event reporting.
- `MultiAgentCommunication`: bounded in-process message bus for registered agents.
- `SharedMemory`: bounded in-memory namespaced records. Persistence is not enabled by this module.
- `SelfCorrectionLoop`: bounded retry/repair callback flow; it does not edit source files by itself.
- `AgentTestingFramework`: contract-test runner for registered agent handlers.

## Run contract tests

From the `backend/` directory:

```sh
node --test agents/agent-engine.test.js
```

The isolated contract suite has been executed by GitHub Actions: 11 tests passed, 0 failed. See [Agent Engine CI](https://github.com/egalego-sudo/Quantum-AI/actions/runs/44891336403). This is not evidence of end-to-end autonomous behavior.

## Security boundaries

- No arbitrary shell execution, dynamic code evaluation, unrestricted file access or general-purpose URL fetching is exposed.
- Tools must be explicitly registered by the host backend.
- Tools marked `requiresApproval` reject calls unless the host supplies `approved: true`.
- The execution loop has task-count/step/retry/time bounds.
- Memory and message history are bounded and in-process only.
- Production actions, device settings, deployments, payments, destructive writes and external app operations must remain behind explicit user approval in the host application.

## Current backend integration

The authenticated `POST /v1/agent/plan` route creates a device-bound, expiring preview and a validated three-task graph using the shared `AgentController` and `TaskPlanningEngine`.

After the user explicitly confirms the exact preview hash from the same device, `POST /v1/agent/confirm` runs three bounded, deterministic validation agents:

1. `request_guard` validates the request bounds.
2. `plan_auditor` validates the generated plan size and treats model-produced text as untrusted display data.
3. `action_guard` validates the fixed action allow-list and explicitly does not authorize Android execution by itself.

The backend returns the Agent Engine task summary. Android requires a fully completed engine summary before it runs the separately allow-listed local action. Backend engine tasks have no external side effects, no shell, no arbitrary network access, and no model-controlled tool invocation. The backend confirmation still reports `executionStarted: false`; Android remains responsible for the device action after validating the response.

## Versioned structured-plan validation (stage 1)

`agent-plan-schema.js` validates optional schema-version-1 plans before a preview is created. It accepts only a bounded goal and up to eight data-only tasks (`id`, `title`, `description`, `dependsOn`, `expectedOutput`), rejects unknown fields, duplicate IDs, missing dependencies, cycles, control characters and oversized JSON, and normalizes the result. There are deliberately no tool, command, URL, file, permission or execution fields. The validated plan is included in the preview hash. Existing Android clients that send only `planText` remain compatible. This is schema validation only: it does not connect Groq structured output or execute plan tasks.

## Remaining limitations / NOT VERIFIED

- This is bounded orchestration and policy validation, not a general model-generated multi-agent task graph.
- The planner is not yet connected to Groq structured output. The current Android client supplies a generated plan as display text; it is never parsed into executable tool calls.
- No persistent or opt-in cross-session Agent Engine memory is enabled.
- No connected third-party app tools, filesystem automation, SMS sending, payment execution, or arbitrary device control is provided.
- The CI emulator test covers the authenticated preview → engine validation → confirmation → safe local note path. It is not real-device acceptance testing or a signed release verification.

Next stages:
1. Connect a trusted model provider to the versioned schema using strict JSON output and validate every response before preview creation; keep all model output data-only.
2. Persist opt-in execution progress and audit events with inspect/delete controls.
3. Add cancellation and recovery for long-running, user-approved jobs.
4. Add real-device acceptance tests and signed release verification.


## Model-backed structured plan generation

The authenticated `POST /v1/agent/generate-plan` endpoint asks the configured Groq chat-completions model for JSON-only schema-v1 task data. The backend validates the returned JSON locally with `parseStructuredAgentPlanJson` before the Android Action screen can create a preview. Invalid, oversized, malformed, or schema-incompatible model output is rejected; it is never retried as executable text. Android sends the validated structured plan to `/v1/agent/plan`, displays the preview, and still requires explicit user confirmation before running the fixed local allow-list (`open_url`, `dial_number`, `compose_email`, `save_note`, or manual review).

This is model-generated planning plus a narrow Android action bridge, not unrestricted autonomous execution. Task descriptions remain data; they cannot invoke tools, access files/contacts/SMS, make calls, send email, submit payments, or change system settings. Real-device acceptance and signed release installation must be performed separately with a physical test device and an authorized signing keystore; CI emulator/debug success does not prove either.


## Bounded memory retrieval (PR #81)

`SharedMemory` now exposes `searchText({ query, namespace, limit })` for deterministic lexical retrieval over its bounded in-process records. Key matches rank above tag matches, which rank above value-text matches. Queries are Unicode-normalized (including Hindi), namespace filters are applied before ranking, results are capped, and returned entries are cloned.

This remains process-local lexical retrieval. It is not an embedding model, vector database, durable cross-session store, or account-scoped cloud memory. Hosts must not place secrets or sensitive records in this experimental shared memory; persistent storage requires a separately reviewed adapter with encryption, retention, access control, and deletion semantics.
