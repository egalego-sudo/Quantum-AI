# QUANTUM AI Phase 1 (independent JavaScript modules)

This is a new JavaScript implementation based on the Phase 1 capability requirements, not a recovered copy of previously pasted source. Its capability modules are standalone; the explicit adapter integrates them with the existing Agent Engine without modifying that engine.

## Layout
- src/math-engine.js — exact rational arithmetic, expression parsing/evaluation, symbolic differentiation.
- src/logic.js — propositional logic parsing, evaluation, truth tables, equivalence and entailment.
- src/units.js — dimension-safe unit conversion, including affine temperature scales.
- src/phase1-agents.js — request classification, bounded planning, handler execution, independent verification and run history.
- src/agent-engine-adapter.js — registers math, logic and unit capabilities with QUANTUM AI’s existing AgentController.
- test/*.test.js — Node built-in test suite.

## Run
From backend/: npm test
Or from this directory: node --test test/

Requires Node.js 20+ and uses only built-in APIs. No third-party dependency is introduced.

## Integration
The adapter registers three allow-listed Phase 1 agents with the existing `backend/agents/agent-engine.js` `AgentController`. The authenticated `POST /v1/phase1/execute` route accepts one explicit capability and operation. It is disabled unless both `QUANTUM_AI_PHASE1_ENABLED=true` and `QUANTUM_AI_ENV=test|sandbox` are set. Production mode cannot enable this test/sandbox route by setting the feature flag alone. Existing Agent Engine implementation and tests remain unchanged.

## Android Debug Sandbox
The Android navigation shows **Phase 1** only in Debug builds. Its client accepts only the exact Android-emulator host URL `http://10.0.2.2:8080`, uses a private 64-character test token entered in the screen (not persisted), and calls `POST /v1/phase1/execute`. Release builds reject this client path, the production backend hostname is not accepted, and the main manifest keeps cleartext traffic disabled.

For a local Android Emulator test, start the backend on the development computer with:
```sh
QUANTUM_AI_ENV=test QUANTUM_AI_PHASE1_ENABLED=true APP_ACCESS_TOKENS=<64-character-lowercase-hex-test-token> PORT=8080 node backend/server.js
```
Use a newly generated test-only token; do not copy a production token. Keep the process local and stop it after testing. In the Android Debug app, open **Phase 1**, enter that same test token, and run Math, Logic, and Units. No Render URL, production credential, Groq key, database, or paid service is required. The local backend must be running on the host computer; the emulator reaches it through `10.0.2.2`.

## Safety
These tests are deterministic unit and integration tests. The HTTP tests start a local child-process backend with a dummy test token, no provider credentials, and the explicit test-environment gate. The Android client and its CI workflow are restricted to the Debug/Test Sandbox. They do not call production services, use production credentials, modify recordings, or write to external systems.
